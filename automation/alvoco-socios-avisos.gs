/**
 * Alvôco a Recordar: automatic emails to members, driven by the "Sócios" database in Notion.
 *
 * Lives in the same Apps Script project as alvoco-site-forms.gs (second file, "Avisos.gs"),
 * so it shares the Script properties, the member card and the Notion helper.
 *
 * The board only ticks boxes in Notion. Every 5 minutes this file checks the database and:
 *   1. Joia ticked, confirmation not sent yet  -> "A tua inscrição está ativa" (and Estado = Ativo)
 *   2. Joia not ticked, request 7 and 25 days old -> reminder; at 31 days the board gets a list
 *   3. Quota of the year not ticked: from 15 March a reminder, from 1 April a last notice
 *      (and Estado = Quota em atraso)
 *   4. Any "Quota <ano>" ticked (past years, this year or paid ahead) -> "Quota recebida" with one receipt
 *      for all the years ticked together (and Estado back to Ativo if it was in arrears).
 *      Starts only after ativarRecibosQuota() has run once.
 *   5. Any "Quota 2023" to "Quota 2026" ticked: those years were closed by the AG of 26 Dec 2026, so the money is a donation.
 *      One donation receipt for all the years ticked together, amount from "Valor do donativo" (or 5 € a year if empty).
 *      Starts only after ativarDonativos() has run once.
 *   Paid with a paper receipt: write its number in "Recibo em papel" (e.g. 2026/M05) and tick. Nothing is sent;
 *   the number goes to "Recibos" and the column is cleared for the next time.
 *
 * Each email is sent once: Notion keeps track in three columns that prepararAvisos() creates
 * ("Confirmação enviada", "Lembretes de joia", "Avisos de quota").
 *
 * Rules (approved by the board, change them here):
 *   joia within 30 days of the request; quota for the calendar year, paid by 31 March, from 2027 on;
 *   whoever joins from 1 October has the next year covered by the joia.
 */

const JOIA_DIAS = 30;
const QUOTA = 5;
const QUOTA_DESDE = 2027;                   // first year of the automatic quota reminders
const QUOTA_COBRAR_DESDE = 2027;            // reminders list every unpaid year from here (Direção, 13 dez 2026: quotas até 2026 esquecidas)
const QUOTA_PRIMEIRA = 2027;                // oldest "Quota <ano>" column that gets an automatic receipt (AG 26 dez 2026: 2022 a 2026 encerrados, pagamentos desses anos são donativos)
const DONATIVO_ANOS = [2023, 2026];          // AG 26 dez 2026: years closed. A tick in Quota 2023 to 2026 is a donation, with a donation receipt
const QUOTA_LIMITE = { mes: 3, dia: 31 };   // 31 March
const QUOTA_AVISO = { mes: 3, dia: 15 };    // reminder from 15 March
const HORAS = [9, 20];                      // reminders only between 09:00 and 20:59; confirmations at any hour

/** Run once from the editor. Creates the Notion columns, marks what already happened, installs the trigger. Do not run it again: it would mark pending joias as already welcomed. */
function prepararAvisos() {
  const ano = +Utilities.formatDate(new Date(), TZ, 'yyyy');
  const props = { 'Confirmação enviada': { checkbox: {} }, 'Lembretes de joia': { number: { format: 'number' } }, 'Avisos de quota': { rich_text: {} } };
  for (let y = QUOTA_DESDE; y <= ano + 1; y++) props['Quota ' + y] = { checkbox: {} };
  notion('databases/' + P.getProperty('DB_SOCIOS'), { properties: props }, 'patch');

  // Members who already paid before the automation existed must not get a "welcome" now.
  let n = 0;
  socios().forEach(s => {
    const upd = {};
    if (s.joia && !s.confirmada) upd['Confirmação enviada'] = { checkbox: true };
    let marca = s.aviso;
    for (let y = QUOTA_PRIMEIRA; y <= ano + 1; y++) if (s.quota(y) && etapaQuota(marca, y) !== 'ok') marca = marcarQuota(marca, y, 'ok');
    if (marca !== s.aviso) upd['Avisos de quota'] = rt(marca);
    if (Object.keys(upd).length) { atualizar(s.id, upd); n++; }
  });
  P.setProperty('QUOTAS_MARCADAS', '1');

  instalarAcionador();
  console.log('Pronto. Registos marcados como já tratados: ' + n + '.');
}

/** Stops the automatic emails (for example while the real member list is being imported). prepararAvisos turns them back on. */
/** Run ONCE, right after pasting this version, so that ticking any year in Notion sends a receipt.
 *  Marks every quota already ticked as done (no emails), so nobody gets receipts for old payments.
 *  Until it runs, the 5 minute job does not send quota receipts. */
function ativarRecibosQuota() {
  if (P.getProperty('QUOTAS_MARCADAS')) { console.log('Já estava ativo. Nada foi feito.'); return; }
  const trinco = LockService.getScriptLock(); trinco.waitLock(30000);
  try {
    const ano = anoAtual(); let n = 0;
    socios().forEach(s => {
      let marca = s.aviso;
      for (let y = QUOTA_PRIMEIRA; y <= ano + 1; y++) if (s.quota(y) && etapaQuota(marca, y) !== 'ok') marca = marcarQuota(marca, y, 'ok');
      if (marca !== s.aviso) { notion('pages/' + s.id, { properties: { 'Avisos de quota': rt(marca) } }, 'patch'); n++; }
    });
    P.setProperty('QUOTAS_MARCADAS', '1');
    console.log('Pronto. Sócios com quotas antigas marcadas como tratadas: ' + n + '. A partir de agora, cada visto numa Quota envia o recibo.');
  } finally { trinco.releaseLock(); }
}

function pausarAvisos() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'avisos').forEach(t => ScriptApp.deleteTrigger(t));
  console.log('Avisos em pausa. Nenhum email automático sai até correres prepararAvisos.');
}

/** Runs avisos every 5 minutes, so a ticked joia gets its welcome within 5 minutes. Safe to run again: it replaces the old trigger and touches nothing in Notion. */
function instalarAcionador() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'avisos').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('avisos').timeBased().everyMinutes(5).create();
  console.log('Acionador instalado: avisos corre de 5 em 5 minutos.');
}

/** The job that runs every 5 minutes. Safe to run by hand: nothing is sent twice.
 *  sim (optional, for simulations only): { hoje: 'yyyy-MM-dd', hora: 0-23, para: 'email' }.
 *  In a simulation nothing changes in Notion and every email goes to sim.para instead of the member. */
/** Run ONCE, after pasting this version. Creates the "Valor do donativo" column and marks every tick already in
 *  Quota 2023 to 2026 as done (no emails, no receipts). From then on, a new tick in one of those years sends a donation receipt. */
function ativarDonativos() {
  if (P.getProperty('DONATIVOS_MARCADOS')) { console.log('Já estava ativo. Nada foi feito.'); return; }
  const trinco = LockService.getScriptLock(); trinco.waitLock(30000);
  try {
    notion('databases/' + P.getProperty('DB_SOCIOS'), { properties: { 'Valor do donativo': { number: { format: 'euro' } } } }, 'patch');
    let n = 0;
    socios().forEach(s => {
      let marca = s.aviso;
      for (let y = DONATIVO_ANOS[0]; y <= DONATIVO_ANOS[1]; y++) if (s.quota(y) && etapaQuota(marca, y) !== 'ok') marca = marcarQuota(marca, y, 'ok');
      if (marca !== s.aviso) { notion('pages/' + s.id, { properties: { 'Avisos de quota': rt(marca) } }, 'patch'); n++; }
    });
    P.setProperty('DONATIVOS_MARCADOS', '1');
    console.log('Pronto. Sócios com vistos antigos marcados como tratados: ' + n + '. A partir de agora, um visto em Quota 2023 a 2026 envia um recibo de donativo.');
  } finally { trinco.releaseLock(); }
}

function avisos(sim) {
  sim = sim && sim.hoje ? sim : null;
  const trinco = LockService.getScriptLock(); if (!trinco.tryLock(1000)) return;   // a previous run is still going
  try { correrAvisos(sim); } finally { trinco.releaseLock(); }
}

function correrAvisos(sim) {
  const hora = sim ? sim.hora : +Utilities.formatDate(new Date(), TZ, 'H'), hoje_ = sim ? sim.hoje : hoje();
  const relatorio = [];
  const enviar = (s, m) => {
    relatorio.push('N.º ' + n3(s.numero) + ' ' + s.nome + ': ' + m.assunto + (s.email ? '' : m.anexo ? ' (sem email: recibo enviado à Direção)' : ' (sem email, não enviado)'));
    if (!s.email) { if (m.anexo) reciboParaDirecao(s, m, sim); return; }
    GmailApp.sendEmail(sim ? sim.para : s.email, (sim ? '[simulação ' + hoje_ + ', para ' + s.email + '] ' : '') + m.assunto, m.texto, Object.assign({ name: NOME, htmlBody: m.html }, m.anexo ? { attachments: [m.anexo] } : {})); };
  const guardarRecibo = (s, r) => (s.recibos ? s.recibos + '\n' : '') + r.linha;
  const atualizar = (id, properties) => { if (!sim) notion('pages/' + id, { properties }, 'patch'); };
  const diasDesde = iso => Math.floor((new Date(hoje_ + 'T00:00:00Z') - new Date(iso.slice(0, 10) + 'T00:00:00Z')) / 864e5);
  const ano = +hoje_.slice(0, 4), deHoras = hora >= HORAS[0] && hora <= HORAS[1];
  const expirados = [];
  const todos = socios();
  todos.forEach(s => {
    if (/Saiu|Sem efeito|Em memória/.test(s.estado)) return;   // members without email still get their Estado updated; only the email is skipped
    try {
      // wait until the page has been still for 3 minutes: several years ticked one after the other go in one receipt,
      // and "Recibo em papel" can be filled in before or right after the tick
      const parado = sim || !s.editado || (Date.now() - new Date(s.editado).getTime()) >= 3 * 60 * 1000;
      // Paid with a paper receipt (column "Recibo em papel", e.g. 2026/M05): register it, no PDF and no email, then clear the column
      const papel = (upd, linha) => { upd['Recibos'] = rt((s.recibos ? s.recibos + '\n' : '') + s.papel + ' ' + linha + ' (papel, ' + hoje_.split('-').reverse().join('/') + ')');
        upd['Recibo em papel'] = { rich_text: [] }; relatorio.push('N.º ' + n3(s.numero) + ' ' + s.nome + ': ' + linha + ' com recibo em papel ' + s.papel + ' (sem email)'); atualizar(s.id, upd); };
      // 1. joia ticked: welcome
      if (s.joia && !s.confirmada) {
        if (!parado) return;
        if (s.papel) {
          const upd = { 'Confirmação enviada': { checkbox: true }, 'Estado': { select: { name: 'Ativo' } } };
          if (!s.admissao) upd['Data de admissão'] = { date: { start: hoje_ } };
          papel(upd, 'joia'); return;
        }
        const r = recibo(Object.assign({}, s, { admissao: s.admissao || hoje_ }), 'joia', +(s.admissao || hoje_).slice(0, 4), !!sim);
        enviar(s, Object.assign(emailAtivo(s), { anexo: r.pdf }));
        const upd = { 'Confirmação enviada': { checkbox: true }, 'Estado': { select: { name: 'Ativo' } }, 'Recibos': rt(guardarRecibo(s, r)) };
        if (!s.admissao) upd['Data de admissão'] = { date: { start: hoje_ } };
        atualizar(s.id, upd);
        return;
      }
      // 2. joia missing
      if (!s.joia && s.pedido) {
        const dias = diasDesde(s.pedido);
        if (dias >= JOIA_DIAS + 1 && s.lembretes < 3) { expirados.push(s); atualizar(s.id, { 'Lembretes de joia': { number: 3 } }); return; }
        if (!deHoras) return;
        if (dias >= JOIA_DIAS - 5 && s.lembretes < 2) { enviar(s, emailJoia(s, true)); atualizar(s.id, { 'Lembretes de joia': { number: 2 } }); return; }
        if (dias >= 7 && s.lembretes < 1) { enviar(s, emailJoia(s, false)); atualizar(s.id, { 'Lembretes de joia': { number: 1 } }); return; }
        return;
      }
      if (!s.joia) return;
      // 3a. years closed by the AG (2023 to 2026) ticked: a donation, one receipt for all of them
      if (P.getProperty('DONATIVOS_MARCADOS')) {
        const anosDon = [];
        for (let y = DONATIVO_ANOS[0]; y <= DONATIVO_ANOS[1]; y++) if (s.quota(y) && etapaQuota(s.aviso, y) !== 'ok' && !cobertoPelaJoia(s, y)) anosDon.push(y);
        if (anosDon.length && parado) {
          let marca = s.aviso; anosDon.forEach(y => { marca = marcarQuota(marca, y, 'ok'); });
          const valor = s.donativo > 0 ? s.donativo : QUOTA * anosDon.length;
          const upd = { 'Avisos de quota': rt(marca), 'Valor do donativo': { number: null } };
          if (s.papel) { papel(upd, 'donativo ' + listaAnos(anosDon) + ', ' + String(valor).replace('.', ',') + ' €'); return; }
          const r = recibo(s, 'donativo', anosDon, !!sim, valor);
          enviar(s, Object.assign(emailDonativo(s, anosDon, valor), { anexo: r.pdf }));
          upd['Recibos'] = rt(guardarRecibo(s, r));
          atualizar(s.id, upd);
          return;   // a quota ticked at the same time goes in the next run, with its own receipt
        }
      }
      // 3. quotas ticked in Notion, any year (past, current or paid ahead): one receipt for all the years ticked and not yet receipted
      if (P.getProperty('QUOTAS_MARCADAS')) {
        const novas = [];
        for (let y = QUOTA_PRIMEIRA; y <= ano + 1; y++) if (s.quota(y) && etapaQuota(s.aviso, y) !== 'ok' && !cobertoPelaJoia(s, y) && y > DONATIVO_ANOS[1]) novas.push(y);
        if (novas.length && parado && s.papel) {
          let marca = s.aviso; novas.forEach(y => { marca = marcarQuota(marca, y, 'ok'); });
          const upd = { 'Avisos de quota': rt(marca) };
          if (s.estado === 'Quota em atraso' && novas.indexOf(ano) >= 0) upd['Estado'] = { select: { name: 'Ativo' } };
          papel(upd, (novas.length > 1 ? 'quotas ' : 'quota ') + listaAnos(novas)); return;
        }
        if (novas.length && parado) {
          const r = recibo(s, 'quota', novas, !!sim);
          enviar(s, Object.assign(emailQuotaRecebida(s, novas), { anexo: r.pdf }));
          let marca = s.aviso; novas.forEach(y => { marca = marcarQuota(marca, y, 'ok'); });
          const upd = { 'Avisos de quota': rt(marca), 'Recibos': rt(guardarRecibo(s, r)) };
          if (s.estado === 'Quota em atraso' && novas.indexOf(ano) >= 0) upd['Estado'] = { select: { name: 'Ativo' } };
          atualizar(s.id, upd);
          return;
        }
      }
      // 4. reminders for this year's quota, from 2027, only for members whose joia does not cover it
      if (ano < QUOTA_DESDE || cobertoPelaJoia(s, ano) || s.quota(ano)) return;
      const devidos = emFalta(s, ano);
      const etapa = etapaQuota(s.aviso, ano);
      if (!deHoras) return;
      const md = hoje_.slice(5), limite = pad(QUOTA_LIMITE.mes) + '-' + pad(QUOTA_LIMITE.dia), aviso = pad(QUOTA_AVISO.mes) + '-' + pad(QUOTA_AVISO.dia);
      if (md > limite && etapa !== 'atraso') {
        enviar(s, emailQuota(s, devidos, true));
        atualizar(s.id, { 'Avisos de quota': rt(marcarQuota(s.aviso, ano, 'atraso')), 'Estado': { select: { name: 'Quota em atraso' } } });
      } else if (md >= aviso && md <= limite && !etapa) {
        enviar(s, emailQuota(s, devidos, false));
        atualizar(s.id, { 'Avisos de quota': rt(marcarQuota(s.aviso, ano, 'aviso')) });
      }
    } catch (err) { console.error('Sócio ' + s.numero + ': ' + err); }
  });
  if (expirados.length) {
    relatorio.push('Direção: ' + expirados.length + ' pedido(s) sem joia há mais de ' + JOIA_DIAS + ' dias');
    GmailApp.sendEmail(sim ? sim.para : P.getProperty('EMAIL_DIRECAO'), 'Pedidos de sócio sem joia há mais de ' + JOIA_DIAS + ' dias',
      'Estes pedidos passaram o prazo da joia. Se não houver notícias, muda o Estado para "Sem efeito" no Notion (o número não volta a ser usado).\n\n' +
      expirados.map(s => 'N.º ' + s.numero + ': ' + s.nome + ' (' + s.email + '), pedido a ' + s.pedido).join('\n'), { name: NOME, htmlBody: emailDirecao({
        titulo: expirados.length + (expirados.length > 1 ? ' pedidos de sócio sem joia' : ' pedido de sócio sem joia'),
        antes: ['Estes pedidos passaram os ' + JOIA_DIAS + ' dias do prazo da joia.'],
        campos: expirados.map(s => ['N.º ' + n3(s.numero), escHtml(s.nome) + '<br><span style="font-size:14px;color:#4b5a50">' + escHtml(s.email) + ', pedido a ' + s.pedido.split('-').reverse().join('/') + '</span>']),
        depois: ['Se não houver notícias, muda o Estado para <b>Sem efeito</b> no Notion. O número não volta a ser usado.'] }) });
  }
  // From 15 March, once a year: the board gets the members WITHOUT email whose quota is still unpaid (the others got the reminder)
  const chaveAviso = 'RESUMO_AVISO_' + ano, md_ = hoje_.slice(5);
  if (ano >= QUOTA_DESDE && deHoras && md_ >= pad(QUOTA_AVISO.mes) + '-' + pad(QUOTA_AVISO.dia) && md_ <= pad(QUOTA_LIMITE.mes) + '-' + pad(QUOTA_LIMITE.dia) && (sim || !P.getProperty(chaveAviso))) {
    const semEmail = todos.filter(s => s.joia && !s.email && !/Saiu|Sem efeito|Em memória/.test(s.estado) && !cobertoPelaJoia(s, ano) && !s.quota(ano));
    if (semEmail.length) {
      relatorio.push('Direção: ' + semEmail.length + ' sócio(s) sem email com a quota de ' + ano + ' por pagar');
      GmailApp.sendEmail(sim ? sim.para : P.getProperty('EMAIL_DIRECAO'), 'Sócios sem email com a quota de ' + ano + ' por pagar: ' + semEmail.length,
        'Os outros sócios já receberam o lembrete por email. Estes não têm email: lembrem-nos por WhatsApp, por telefone ou em pessoa. O prazo é 31 de março.\n\n' +
        semEmail.map(s => 'N.º ' + n3(s.numero) + ': ' + s.nome + (s.telemovel ? '\n   WhatsApp, já com a mensagem escrita: ' + whatsapp(s, emFalta(s, ano)) : ' (sem telemóvel)')).join('\n'), { name: NOME, htmlBody: emailDirecao({
          titulo: semEmail.length + (semEmail.length > 1 ? ' sócios sem email com a quota por pagar' : ' sócio sem email com a quota por pagar'),
          antes: ['Os outros sócios já receberam o lembrete por email. Estes não têm email: lembrem-nos por WhatsApp, por telefone ou em pessoa. O prazo é <b>31 de março</b>.'],
          campos: semEmail.map(s => ['N.º ' + n3(s.numero), escHtml(s.nome) + '<br><span style="font-size:14px;color:#4b5a50">' + listaAnos(emFalta(s, ano)) +
            (s.telemovel ? '. <a href="' + whatsapp(s, emFalta(s, ano)) + '" style="color:#476949;font-weight:600">Enviar WhatsApp</a>' : ', sem telemóvel') + '</span>']) }) });
    }
    if (!sim) P.setProperty(chaveAviso, hoje_);
  }
  // From 1 April, once a year: the board gets the full list of quotas still unpaid, including members without email
  const chaveResumo = 'RESUMO_ATRASO_' + ano;
  if (ano >= QUOTA_DESDE && deHoras && hoje_.slice(5) > pad(QUOTA_LIMITE.mes) + '-' + pad(QUOTA_LIMITE.dia) && (sim || !P.getProperty(chaveResumo))) {
    const faltam = todos.filter(s => s.joia && !/Saiu|Sem efeito|Em memória/.test(s.estado) && !cobertoPelaJoia(s, ano) && !s.quota(ano));
    if (faltam.length) {
      relatorio.push('Direção: ' + faltam.length + ' quota(s) de ' + ano + ' por pagar');
      GmailApp.sendEmail(sim ? sim.para : P.getProperty('EMAIL_DIRECAO'), 'Quotas de ' + ano + ' por pagar: ' + faltam.length,
        'O prazo acabou a 31 de março. Estes sócios ainda não têm o visto na Quota ' + ano + '. Quem tem email já recebeu o aviso. O Regulamento Interno (artigo 7.º) pede que a Direção contacte cada um pessoalmente até 15 de abril.\n\n' +
        faltam.map(s => 'N.º ' + n3(s.numero) + ': ' + s.nome + (s.email ? '' : ' (sem email)' + (s.telemovel ? '\n   WhatsApp, já com a mensagem escrita: ' + whatsapp(s, emFalta(s, ano), true) : ''))).join('\n'), { name: NOME, htmlBody: emailDirecao({
          titulo: faltam.length + (faltam.length > 1 ? ' sócios com quotas por pagar' : ' sócio com quotas por pagar'),
          antes: ['O prazo acabou a 31 de março. Quem tem email já recebeu o aviso. O Regulamento Interno (artigo 7.º) pede que a Direção contacte cada um pessoalmente até <b>15 de abril</b>. A ligação Enviar WhatsApp abre a conversa com a mensagem já escrita.'],
          campos: faltam.map(s => ['N.º ' + n3(s.numero), escHtml(s.nome) + '<br><span style="font-size:14px;color:#4b5a50">' + listaAnos(emFalta(s, ano)) +
            (s.email ? ', aviso enviado por email' : s.telemovel ? ', sem email. <a href="' + whatsapp(s, emFalta(s, ano), true) + '" style="color:#476949;font-weight:600">Enviar WhatsApp</a>' : ', sem email nem telemóvel') + '</span>']) }) });
    }
    if (!sim) P.setProperty(chaveResumo, hoje_);
  }
  // Next year's quota column, ready before January
  if (!sim && hoje_.slice(5) >= '12-01') garantirColuna('Quota ' + (ano + 1));
  console.log((sim ? 'Simulação de ' + hoje_ + ' às ' + hora + 'h. ' : '') + (relatorio.length ? relatorio.length + ' email(s):\n' + relatorio.join('\n') : 'Nenhum email a enviar.'));
}

/* ---------- simulations: change the date, run, read the log. Emails come to you, Notion is not touched. ---------- */

function simular(data, hora) { avisos({ hoje: data, hora: hora === undefined ? 10 : hora, para: Session.getActiveUser().getEmail() }); }
function simularJoia7Dias()      { simular(somarDias(hoje(), 7)); }
function simularJoia25Dias()     { simular(somarDias(hoje(), 25)); }
function simularJoia31Dias()     { simular(somarDias(hoje(), 31)); }
function simularAvisoQuota()     { simular((anoAtual() + 1) + '-03-16'); }
function simularQuotaEmAtraso()  { simular((anoAtual() + 1) + '-04-02'); }
function somarDias(iso, n) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

/* ---------- emails ---------- */

function emailAtivo(s) {
  const prox = cobertoPelaJoia(s, anoAtual() + 1) ? anoAtual() + 2 : anoAtual() + 1;
  return molde(s, 'A tua inscrição está ativa', [
    'Olá, ' + s.proprio + '.',
    'Recebemos a joia. A partir de hoje fazes parte do Alvôco a Recordar, com o número de sócio <b>' + n3(s.numero) + '</b>. O recibo segue em anexo.',
    'Vamos dar-te notícias da Caminhada Noturna, dos encontros e das outras atividades da associação.',
    'A próxima quota, de <b>' + QUOTA + ' €</b>, é a de ' + prox + ' e paga-se até 31 de março desse ano. Enviamos-te um lembrete antes do prazo.'
  ], false);
}

function emailJoia(s, ultimo) {
  return molde(s, ultimo ? 'O teu pedido de inscrição termina dentro de 5 dias' : 'Falta a joia para concluir a tua inscrição', [
    'Olá, ' + s.proprio + '.',
    ultimo ? 'Se a joia, de <b>' + JOIA + ' €</b>, não chegar nos próximos 5 dias, o pedido de inscrição fica sem efeito.'
           : 'Recebemos o teu pedido de inscrição há uma semana, mas a joia, de <b>' + JOIA + ' €</b>, ainda não chegou.',
    'Podes pagar de uma destas formas:'
  ], true, ['Se já pagaste, não precisas de fazer nada. Às vezes demora alguns dias a chegar até nós.']);
}

/** anos: every unpaid year, e.g. [2026, 2027]. */
function emailQuota(s, anos, atraso) {
  anos = [].concat(anos);
  const varios = anos.length > 1, lista = listaAnos(anos), total = '<b>' + (QUOTA * anos.length) + ' €</b>';
  const assunto = atraso ? (varios ? 'As tuas quotas de ' + lista + ' ficaram por pagar' : 'A tua quota de ' + lista + ' ficou por pagar')
                         : (varios ? 'As tuas quotas de ' + lista + ' ainda não foram pagas' : 'A tua quota de ' + lista + ' ainda não foi paga');
  const corpo = atraso
    ? ['O prazo ' + (varios ? 'das quotas de ' : 'da quota de ') + lista + ' terminou a 31 de março e ainda não recebemos o teu pagamento, ' + (varios ? 'no total de ' : 'de ') + total + '. Pode ter sido só esquecimento, acontece a todos.',
       'Enquanto ' + (varios ? 'as quotas estiverem' : 'a quota estiver') + ' por pagar, o Regulamento Interno não permite votar nem ser eleito nas Assembleias Gerais. Continuas a ser sócio, com o teu número de sempre, e tudo volta ao normal no dia em que pagares.',
       'Se houver alguma dificuldade, fala connosco. Estamos aqui para ajudar.']
    : ['Ainda não recebemos ' + (varios ? 'as tuas quotas de ' + lista + ', no total de ' : 'a tua quota de ' + lista + ', de ') + total + '. O prazo termina a <b>31 de março</b>.'];
  return molde(s, assunto, ['Olá, ' + s.proprio + '.'].concat(corpo, ['Podes pagar de uma destas formas:']), true,
    ['Se pagaste nos últimos dias, não precisas de fazer nada. O recibo chega por email assim que registarmos o pagamento.']);
}

function emailQuotaRecebida(s, ano) {
  const anos = [].concat(ano), varios = anos.length > 1;
  return molde(s, (varios ? 'Quotas de ' : 'Quota de ') + listaAnos(anos) + (varios ? ' recebidas' : ' recebida'), [
    'Olá, ' + s.proprio + '.',
    (varios ? 'Recebemos as tuas quotas de ' : 'Recebemos a tua quota de ') + listaAnos(anos) + '. Está tudo em dia. O recibo segue em anexo.',
    'Obrigado por continuares a caminhar connosco.'
  ], false);
}

/** Money for a year the AG closed (2023 to 2026): thanked as a donation, the years named, never called a quota. */
function emailDonativo(s, anos, valor) {
  anos = [].concat(anos); const varios = anos.length > 1;
  // first year not paid (nor covered by the joia) from the current year on, and never before 2027
  let prox = Math.max(anoAtual(), DONATIVO_ANOS[1] + 1); while (s.quota(prox) || cobertoPelaJoia(s, prox)) prox++;
  const passouPrazo = prox === anoAtual() && hoje().slice(5) > pad(QUOTA_LIMITE.mes) + '-' + pad(QUOTA_LIMITE.dia);
  const euros = valor % 1 ? valor.toFixed(2).replace('.', ',') : String(valor);
  return molde(s, 'Obrigado pelo teu donativo', [
    'Olá, ' + s.proprio + '.',
    'Recebemos o teu contributo de <b>' + euros + ' €</b>, relativo ' + (varios ? 'aos anos de ' : 'ao ano de ') + listaAnos(anos) + '. O recibo segue em anexo.',
    'Na Assembleia Geral de 26 de dezembro de 2026, os sócios decidiram dar por encerradas as quotas até 2026. Por isso, este valor fica registado como um donativo à associação.',
    passouPrazo ? 'A quota de ' + prox + ' ainda está por pagar. Se já a pagaste, não precisas de fazer nada.'
                : 'A próxima quota é a de ' + prox + ' e paga-se até 31 de março' + (prox === anoAtual() ? '.' : ' desse ano.'),
    'Obrigado por continuares a caminhar connosco.'
  ], false);
}

/** Same look as the welcome email: card, paragraphs, optional payment table, signature. */
function molde(s, assunto, paragrafos, comPagamento, depois) {
  depois = depois || [];
  const p = t => '<p style="margin:0 0 16px">' + t + '</p>';
  const formas = formasPagamento();
  const tabela = '<table role="presentation" class="linha" style="border-collapse:collapse;width:100%;margin:0 0 16px;border-top:1px solid #d6dccf">' +
    formas.map(([k, v]) => '<tr style="border-bottom:1px solid #d6dccf"><td style="padding:10px 16px 10px 0;vertical-align:top;font-weight:600;white-space:nowrap">' + k + '</td><td style="padding:10px 0;vertical-align:top">' + v + '</td></tr>').join('') + '</table>' +
    p('Na descrição do pagamento, indica por favor o número de sócio, <b>' + n3(s.numero) + '</b>.');
  const html = documentoEmail('<div class="fundo" style="background:#eceee6;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#14201a;font-size:16px;line-height:1.55">' +
    '<div class="folha" style="max-width:520px;margin:0 auto;background:#f6f8f3;padding:32px 28px">' + cartao(s.nome, s.numero) +
    paragrafos.map(p).join('') + (comPagamento ? tabela : '') + depois.map(p).join('') +
    '<p class="assin" style="margin:24px 0 0;font-size:14px;color:#4b5a50">' + NOME + '<br>Alvoco das Várzeas</p></div></div>');
  const semTags = t => t.replace(/<br>/g, ', ').replace(/<[^>]+>/g, '');
  const texto = paragrafos.map(semTags).join('\n\n') +
    (comPagamento ? '\n\n' + formas.map(([k, v]) => k + ': ' + semTags(v)).join('\n') + '\n\nNa descrição do pagamento, indica por favor o número de sócio, ' + n3(s.numero) + '.' : '') +
    depois.map(t => '\n\n' + semTags(t)).join('') +
    '\n\n' + NOME + '\nAlvoco das Várzeas';
  return { assunto, texto, html };
}

function formasPagamento() {
  const mbway = clean(P.getProperty('MBWAY') || P.getProperty('MbWay') || P.getProperty('MB_WAY')), iban = clean(P.getProperty('IBAN'));
  const f = [];
  if (mbway) f.push(['MB WAY', mbway]);
  if (iban) f.push(['Transferência', iban + '<br>em nome da ' + NOME]);
  f.push(['Em mão', 'a qualquer membro da Direção, em Alvoco']);
  return f;
}


/** Sends every automatic email to the account running the script, with a sample member. Nothing changes in Notion. */
function testarAvisos() {
  const s = { nome: 'Teste Site', proprio: 'Teste', numero: 45, admissao: hoje() };
  const para = Session.getActiveUser().getEmail(), ano = anoAtual();
  [emailAtivo(s), emailJoia(s, false), emailJoia(s, true), emailQuota(s, [ano], false), emailQuota(s, [ano - 1, ano], true), emailQuotaRecebida(s, [ano - 1, ano]), emailDonativo(Object.assign({}, s, { quota: () => false }), [2025, 2026], 10)]
    .forEach(m => GmailApp.sendEmail(para, '[teste] ' + m.assunto, m.texto, { name: NOME, htmlBody: m.html }));
}

/* ---------- Notion ---------- */

function socios() {
  const out = []; let cursor;
  do {
    const r = notion('databases/' + P.getProperty('DB_SOCIOS') + '/query', Object.assign({ page_size: 100, filter: { property: COL_NUMERO, number: { is_not_empty: true } } }, cursor ? { start_cursor: cursor } : {}));
    r.results.forEach(pg => {
      const pr = pg.properties, nome = texto(pr['Nome completo']);
      out.push({
        id: pg.id, numero: pr[COL_NUMERO].number, nome, proprio: nome.split(' ')[0], editado: pg.last_edited_time || '',
        email: clean(pr['Email'] && pr['Email'].email).toLowerCase(),
        estado: pr['Estado'] && pr['Estado'].select ? pr['Estado'].select.name : '',
        joia: !!(pr['Joia'] && pr['Joia'].checkbox),
        confirmada: !!(pr['Confirmação enviada'] && pr['Confirmação enviada'].checkbox),
        lembretes: (pr['Lembretes de joia'] && pr['Lembretes de joia'].number) || 0,
        aviso: texto(pr['Avisos de quota']),
        nif: texto(pr['NIF']), recibos: texto(pr['Recibos']), papel: texto(pr['Recibo em papel']),
        telemovel: clean(pr['Telemóvel'] && pr['Telemóvel'].phone_number),
        pedido: pr['Data do pedido'] && pr['Data do pedido'].date ? pr['Data do pedido'].date.start : '',
        admissao: pr['Data de admissão'] && pr['Data de admissão'].date ? pr['Data de admissão'].date.start : '',
        donativo: (pr['Valor do donativo'] && pr['Valor do donativo'].number) || 0,
        quota: ano => !!(pr['Quota ' + ano] && pr['Quota ' + ano].checkbox)
      });
    });
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor);
  return out;
}

function atualizar(id, properties) { notion('pages/' + id, { properties }, 'patch'); }   // used by prepararAvisos

function garantirColuna(nome) {
  const db = notion('databases/' + P.getProperty('DB_SOCIOS'), null, 'get');
  if (!db.properties[nome]) notion('databases/' + P.getProperty('DB_SOCIOS'), { properties: { [nome]: { checkbox: {} } } }, 'patch');
}

/* ---------- small helpers ---------- */

/** Free alternative to SMS: a WhatsApp link with the reminder already written. The board taps it and presses send. */
function whatsapp(s, anos, atraso) {
  anos = [].concat(anos); const varios = anos.length > 1;
  const quota = (varios ? 'as quotas de ' + listaAnos(anos) + ', no total de ' : 'a quota de ' + listaAnos(anos) + ', de ') + (QUOTA * anos.length) + ' €';
  const msg = 'Olá, ' + s.proprio + '! Daqui é o Alvôco a Recordar. ' +
    (atraso
      ? 'Ainda não nos chegou o pagamento d' + quota + '. Pode ter sido esquecimento, acontece a todos. Enquanto estiver por pagar, não dá para votar nem ser eleito nas Assembleias, mas continuas a ser sócio e tudo volta ao normal no dia em que pagares. Se houver alguma dificuldade, diz-nos. '
      : 'Só para lembrar que ' + quota + ', se paga até 31 de março. ') +
    'Podes pagar por MB WAY, por transferência ou em mão a alguém da Direção, com o número de sócio ' + n3(s.numero) + ' na descrição. Obrigado por continuares connosco!';
  return linkWhatsapp(s, msg);
}

function linkWhatsapp(s, msg) {
  let n = String(s.telemovel).replace(/[^\d+]/g, '').replace(/^00/, '+');
  if (!n.startsWith('+')) n = (n.length === 9 ? '351' : '') + n; else n = n.slice(1);
  return 'https://wa.me/' + n + '?text=' + encodeURIComponent(msg);
}

/** A receipt for a member without email goes to the association, with the PDF, to forward by WhatsApp or print and hand over. */
function reciboParaDirecao(s, m, sim) {
  const wa = s.telemovel ? linkWhatsapp(s, 'Olá, ' + s.proprio + '! Daqui é o Alvôco a Recordar. Recebemos o teu pagamento, muito obrigado. Aqui vai o teu recibo. Um abraço!') : '';
  const titulo = 'O sócio n.º ' + n3(s.numero) + ' não tem email: o recibo tem de lhe chegar por outra via';
  const antes = s.nome + ' não tem email, por isso o recibo não lhe foi enviado. Está em anexo. ' +
    (wa ? 'Envia-lho por WhatsApp (a ligação abaixo já tem a mensagem escrita, só falta juntar o PDF) ou imprime-o e entrega-o em mão.'
        : 'Também não tem telemóvel registado: imprime-o e entrega-o em mão.');
  GmailApp.sendEmail(sim ? sim.para : P.getProperty('EMAIL_DIRECAO'), (sim ? '[simulação] ' : '') + 'Recibo para entregar em mão ou por WhatsApp: sócio n.º ' + n3(s.numero) + ', sem email',
    antes + '\n\nSócio: ' + n3(s.numero) + ', ' + s.nome + '\nAssunto: ' + m.assunto + (wa ? '\nWhatsApp, já com a mensagem escrita (depois junta o PDF): ' + wa : '') +
    '\n\nO texto que o sócio receberia por email:\n\n' + m.texto,
    { name: NOME, attachments: [m.anexo], htmlBody: emailDirecao({
      titulo, antes: [antes],
      campos: [['Sócio', n3(s.numero) + ', ' + escHtml(s.nome)], ['Assunto', escHtml(m.assunto)],
               ['Telemóvel', wa ? '<a href="' + wa + '" style="color:#476949;font-weight:600">Enviar WhatsApp</a> e junta o PDF' : 'sem telemóvel']],
      mensagem: m.texto }) });
}

/** Unpaid years from QUOTA_COBRAR_DESDE to ano, leaving out the years the joia covers. */
const emFalta = (s, ano) => { const a = []; for (let y = QUOTA_COBRAR_DESDE; y <= ano; y++) if (!s.quota(y) && !cobertoPelaJoia(s, y)) a.push(y); return a; };

// "Avisos de quota" keeps one step per year, for example "2027:ok 2028:aviso"
const etapaQuota = (txt, ano) => { const m = String(txt || '').match(new RegExp('(^|\\s)' + ano + ':(\\w+)')); return m ? m[2] : ''; };
const marcarQuota = (txt, ano, etapa) => (String(txt || '').replace(new RegExp('(^|\\s)' + ano + ':\\w+', 'g'), '').trim() + ' ' + ano + ':' + etapa).trim();

const texto = pr => !pr ? '' : (pr.title || pr.rich_text || []).map(t => t.plain_text).join('').trim();
const rt = v => ({ rich_text: [{ text: { content: v } }] });
const pad = v => String(v).padStart(2, '0');
const n3 = v => String(v).padStart(3, '0');
const anoAtual = () => +Utilities.formatDate(new Date(), TZ, 'yyyy');

/** The joia pays the year of entry; from 1 October it also pays the next year. */
function cobertoPelaJoia(s, ano) {
  const d = s.admissao || s.pedido; if (!d) return false;
  const y = +d.slice(0, 4), md = d.slice(5, 10);
  return ano === y || (ano === y + 1 && md >= '10-01');
}
