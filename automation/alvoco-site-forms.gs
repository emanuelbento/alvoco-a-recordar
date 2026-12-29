/**
 * Alvôco a Recordar: site forms to Notion and email.
 *
 * Runs as a web app inside the association's Google account, so the emails
 * leave from the association's own Gmail. Nothing here holds a secret:
 * everything sensitive lives in Script properties.
 *
 * Script properties (Project settings > Script properties):
 *   NOTION_TOKEN     secret of the Notion internal integration
 *   DB_SOCIOS        id of the "Sócios" database
 *   DB_MENSAGENS     id of the "Mensagens do site" database
 *   EMAIL_DIRECAO    address that is told about every new member and message
 *   MBWAY            number for MB WAY payments (MbWay and MB_WAY also work) (leave empty if the board does not use it)
 *   IBAN             the association's IBAN
 *   TEXTO_PAGAMENTO  optional: replaces the payment block with a text of the board's own.
 *                    Script properties keep one line, so write it without line breaks.
 */
const P = PropertiesService.getScriptProperties();
const TZ = 'Europe/Lisbon';
const NOME = 'Associação Alvôco a Recordar';
// Name of the member number column in Notion. If it is renamed in Notion, change it here too.
const COL_NUMERO = 'N.º sócio';
// Images for the welcome email, in the public repository, served by jsDelivr at a fixed commit (email clients do not show SVG)
const IMG = 'https://cdn.jsdelivr.net/gh/emanuelbento/alvoco-a-recordar@d260504e0ba9df054247fb063dfa9d1bcc8d1c25/site/';
const PAGAMENTOS = { 'MB WAY': 'MB WAY', 'Transferência bancária': 'Transferência bancária', 'Em mão, em Alvoco': 'Em mão', 'Em mão': 'Em mão' };
const ASSUNTOS = ['Dúvida', 'Caminhada Noturna', 'Sócios e quotas', 'Partilhar uma memória'];

function doPost(e) {
  let out;
  try {
    const d = JSON.parse((e.postData && e.postData.contents) || '{}');
    // "website" is a field people never see. Only bots fill it, and they get a quiet yes.
    if (clean(d.website)) return json({ ok: true });
    out = d.tipo === 'contacto' ? contacto(d) : socio(d);
  } catch (err) {
    console.error(err);
    out = { ok: false, erro: 'Não foi possível registar. Tenta de novo ou escreve-nos por email.' };
  }
  return json(out);
}

function socio(d) {
  // The site sends the full name in "nome". Older pages sent "nome" and "apelido" apart: both work.
  const completo = clean([d.nome, d.apelido].filter(Boolean).join(' ')), proprio = completo.split(' ')[0], email = clean(d.email).toLowerCase();
  if (completo.split(' ').length < 2 || !isEmail(email) || !d.declaro || !d.dados) return { ok: false, erro: 'Faltam dados obrigatórios.' };

  // One number per person: a second submit with the same email gets the number already given.
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  let numero, page;
  try {
    const dup = notion('databases/' + P.getProperty('DB_SOCIOS') + '/query', { page_size: 1, filter: { and: [{ property: 'Email', email: { equals: email } }, { property: 'Estado', select: { does_not_equal: 'Sem efeito' } }] } });
    if (dup.results.length) return { ok: true, numero: dup.results[0].properties[COL_NUMERO].number, repetido: true };

    numero = proximoNumero();
    page = notion('pages', { parent: { database_id: P.getProperty('DB_SOCIOS') }, properties: {
      'Nome completo': { title: [{ text: { content: completo } }] },
      [COL_NUMERO]: { number: numero },
      'Estado': { select: { name: 'Novo' } },
      'Origem': { select: { name: 'Site' } },
      'Data do pedido': { date: { start: hoje() } },
      'Email': { email: email },
      'Telemóvel': { phone_number: clean(d.telemovel) || null },
      'Data de nascimento': { date: nascimento(d) },
      'Natural de': txt(d.natural), 'Morada': txt(d.morada), 'Código postal': txt(d.cp), 'Localidade': txt([clean(d.localidade), /^portugal$/i.test(clean(d.pais)) ? '' : clean(d.pais)].filter(Boolean).join(', ')),
      'NIF': txt(d.nif),
      'Pagamento preferido': { select: PAGAMENTOS[clean(d.pagamento)] ? { name: PAGAMENTOS[clean(d.pagamento)] } : null },
      'Declaração aceite': { checkbox: true }, 'Consentimento de dados': { checkbox: true }
    } });
  } finally {
    lock.releaseLock();
  }

  // The record exists from here on. A mail failure must not turn a saved member into an error on the site.
  try {
    const m = boasVindas(proprio, numero, completo);
    GmailApp.sendEmail(email, m.assunto, m.texto, { name: NOME, htmlBody: m.html });
    GmailApp.sendEmail(P.getProperty('EMAIL_DIRECAO'), 'Nova inscrição n.º ' + String(numero).padStart(3, '0') + ': ' + completo,
      completo + ' inscreveu-se no site e ficou com o n.º ' + numero + '.\n\nEmail: ' + email + '\nLocalidade: ' + clean(d.localidade) + '\nPagamento preferido: ' + clean(d.pagamento) +
      '\n\nRegisto no Notion: ' + page.url + '\n\nQuando a joia entrar, marca o visto em Joia no Notion. O recibo e o email de boas-vindas saem sozinhos.',
      { name: NOME, replyTo: email, htmlBody: emailDirecao({
        titulo: 'Nova inscrição n.º ' + String(numero).padStart(3, '0'),
        antes: [escHtml(completo) + ' inscreveu-se no site.'],
        campos: [['Email', escHtml(email)], ['Localidade', escHtml(clean(d.localidade)) || '&nbsp;'], ['Pagamento', escHtml(clean(d.pagamento)) || '&nbsp;']],
        depois: ['Quando a joia entrar, marca o visto em <b>Joia</b> no Notion. O recibo e o email de boas-vindas saem sozinhos.'],
        botao: { texto: 'Abrir no Notion', url: page.url } }) });
  } catch (err) { console.error(err); }

  return { ok: true, numero: numero };
}

function contacto(d) {
  const nome = clean(d['c-nome'] || d.nome), email = clean(d['c-email'] || d.email).toLowerCase(), msg = String(d.mensagem || '').trim();
  if (!nome || !isEmail(email) || !msg) return { ok: false, erro: 'Faltam dados obrigatórios.' };
  const assunto = ASSUNTOS.indexOf(clean(d.assunto)) > -1 ? clean(d.assunto) : 'Dúvida';
  const page = notion('pages', { parent: { database_id: P.getProperty('DB_MENSAGENS') }, properties: {
    'Nome': { title: [{ text: { content: nome } }] },
    'Assunto': { select: { name: assunto } },
    'Email': { email: email },
    'Mensagem': txt(msg),
    'Data': { date: { start: hoje() } },
    'Estado': { select: { name: 'Por responder' } }
  } });
  try {
    GmailApp.sendEmail(P.getProperty('EMAIL_DIRECAO'), 'Mensagem do site: ' + assunto + ', de ' + nome,
      msg + '\n\n' + nome + '\n' + email + '\n\nRegisto no Notion: ' + page.url, { name: NOME, replyTo: email, htmlBody: emailDirecao({
        titulo: 'Mensagem do site: ' + escHtml(assunto),
        campos: [['De', escHtml(nome)], ['Email', escHtml(email)]],
        mensagem: msg,
        depois: ['Para responder, basta responder a este email.'],
        botao: { texto: 'Abrir no Notion', url: page.url } }) });
  } catch (err) { console.error(err); }
  return { ok: true };
}

/** The member card from the site, drawn with a table so it survives Gmail, Outlook and Apple Mail. Name and number are live text.
 *  The base is sized for a phone (about 1.6:1 at 340 px wide); the media queries in documentoEmail tune it for very narrow phones and for desktop.
 *  The name gets the full width of the card, so long names break at most once. */
function cartao(completo, numero) {
  const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const exo = "font-family:'Exo','Arial Black',Arial,sans-serif;font-weight:800";
  const small = 'font-size:11px;line-height:1.3;color:#c9d2c4;white-space:nowrap';
  // Gmail's dark mode inverts the text but not the card photo: the two blend layers turn the text back (see documentoEmail)
  const claro = html => '<div class="gm-screen"><div class="gm-diff">' + html + '</div></div>';
  // the number in Exo, like the site: one image per digit (email clients do not load web fonts). Each alt is its digit, so it still reads with images off
  const n3 = String(numero).padStart(3, '0');
  const algarismos = n3.split('').map(d => '<img src="' + IMG + 'email-num/' + d + '.png" width="32" height="38" alt="' + d + '" class="c-dig" ' +
    'style="display:inline-block;width:auto;height:38px;border:0;vertical-align:bottom;font:800 28px/38px Arial,sans-serif;color:#f6f8f3">').join('');
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" background="' + IMG + 'email-card.jpg" bgcolor="#1b2a1f" class="cartao" ' +
    'style="max-width:464px;border-collapse:separate;border-radius:16px;background:#1b2a1f url(' + IMG + 'email-card.jpg) center / cover no-repeat;color:#f6f8f3;margin:0 0 32px">' +
    '<tr><td valign="top" class="c-a" style="padding:18px 0 0 20px"><img src="' + IMG + 'email-logo-white.png" width="80" alt="Alvôco a Recordar" class="c-logo" style="display:block;width:80px;height:auto;border:0;font:11px/1.3 Arial,sans-serif;color:#c9d2c4"></td>' +
    '<td valign="top" align="right" class="cartao-txt c-b" style="padding:18px 20px 0 0;' + small + '">' + claro('Cartão de sócio') + '</td></tr>' +
    '<tr><td valign="bottom" class="c-c" style="padding:32px 0 0 20px">' + claro('<div class="cartao-txt" style="' + small + ';margin:0 0 6px">Sócio n.º</div>') +
    // outside the blend layers: Gmail does not invert images, so the digits must not be turned back
    '<div class="cartao-num" role="img" aria-label="' + n3 + '" style="font-size:0;line-height:0;white-space:nowrap">' + algarismos + '</div></td>' +
    '<td valign="bottom" align="right" class="cartao-txt c-d" style="padding:32px 20px 2px 0;' + small + '">' + claro('Alvoco das Várzeas') + '</td></tr>' +
    '<tr><td colspan="2" class="cartao-txt cartao-nome c-e" style="padding:22px 20px 20px;' + exo + ';font-size:15px;line-height:1.15;letter-spacing:.2px;text-transform:uppercase;color:#f6f8f3">' + claro(esc(completo)) + '</td></tr></table>';
}

/** Emails to the board: the same look as the members' emails, with a slim band instead of the member card.
 *  o: { titulo, antes: [html], campos: [[label, html]], mensagem: text, depois: [html], botao: { texto, url } }.
 *  Values that come from people (names, messages) must arrive already escaped: use escHtml. */
function emailDirecao(o) {
  const p = t => '<p style="margin:0 0 16px">' + t + '</p>';
  const faixa = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" background="' + IMG + 'email-card.jpg" bgcolor="#1b2a1f" ' +
    'style="border-collapse:separate;border-radius:14px;background:#1b2a1f url(' + IMG + 'email-card.jpg) center / cover no-repeat;margin:0 0 28px"><tr>' +
    '<td style="padding:18px 20px"><img src="' + IMG + 'email-logo-white.png" width="80" alt="' + NOME + '" style="display:block;width:80px;height:auto;border:0"></td>' +
    '<td align="right" class="cartao-txt" style="padding:18px 20px;font-size:11px;line-height:1.3;color:#c9d2c4"><div class="gm-screen"><div class="gm-diff">Para a<br>Direção</div></div></td></tr></table>';
  const campos = (o.campos || []).length ? '<table role="presentation" class="linha" style="border-collapse:collapse;width:100%;margin:0 0 20px;border-top:1px solid #d6dccf">' +
    o.campos.map(([k, v]) => '<tr style="border-bottom:1px solid #d6dccf"><td style="padding:10px 16px 10px 0;vertical-align:top;font-weight:600;white-space:nowrap">' + k + '</td><td style="padding:10px 0;vertical-align:top">' + v + '</td></tr>').join('') + '</table>' : '';
  const mensagem = o.mensagem ? '<div class="linha" style="margin:0 0 20px;padding:16px 0;border-top:1px solid #d6dccf;border-bottom:1px solid #d6dccf;white-space:pre-wrap">' + escHtml(o.mensagem) + '</div>' : '';
  const botao = o.botao ? '<p style="margin:8px 0 0"><a href="' + o.botao.url + '" style="display:inline-block;background:#476949;color:#ffffff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">' + o.botao.texto + '</a></p>' : '';
  return documentoEmail('<div class="fundo" style="background:#eceee6;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#14201a;font-size:16px;line-height:1.55">' +
    '<div class="folha" style="max-width:520px;margin:0 auto;background:#f6f8f3;padding:32px 28px">' + faixa +
    '<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;font-weight:700">' + o.titulo + '</h1>' +
    (o.antes || []).map(p).join('') + campos + mensagem + (o.depois || []).map(p).join('') + botao +
    '<p class="assin" style="margin:28px 0 0;font-size:13px;color:#4b5a50">Enviado automaticamente pelo sistema de sócios da ' + NOME + '.</p></div></div>');
}
const escHtml = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Every email goes out as a full document, ready for light and dark mode and for narrow screens.
 *  Apple Mail and iOS: prefers-color-scheme. Outlook (app and web): [data-ogsc] text, [data-ogsb] backgrounds.
 *  Gmail (app, dark mode): inverts colours by itself; the card text is protected by the gm-screen and gm-diff layers. */
function documentoEmail(conteudo) {
  const escuro = '.fundo{background:#0f1712!important}.folha{background:#16211a!important;color:#e8ece4!important}' +
    '.assin{color:#a9b5ab!important}.linha,.linha tr{border-color:#2c3a30!important}';
  const escuroOutlook = '[data-ogsb] .fundo{background:#0f1712!important}[data-ogsb] .folha{background:#16211a!important}' +
    '[data-ogsc] .folha{color:#e8ece4!important}[data-ogsc] .assin{color:#a9b5ab!important}[data-ogsc] .cartao-txt{color:#f6f8f3!important}';
  return '<!DOCTYPE html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>' +
    ':root{color-scheme:light dark;supported-color-schemes:light dark}' +
    // card: the base fits a phone; desktop gets more air, very narrow phones a little less
    '@media (min-width:541px){.c-a{padding:24px 0 0 26px!important}.c-b{padding:24px 26px 0 0!important}.c-logo{width:96px!important}' +
    '.c-c{padding:56px 0 0 26px!important}.c-d{padding:56px 26px 2px 0!important}.c-e{padding:40px 26px 26px!important}.c-dig{height:44px!important}.cartao-nome{font-size:17px!important}}' +
    '@media (max-width:540px){.fundo{padding:0!important}.folha{padding:24px 16px!important}}' +
    '@media (min-width:400px) and (max-width:540px){.c-c,.c-d{padding-top:50px!important}.c-e{padding-top:34px!important}.c-dig{height:40px!important}}' +
    '@media (max-width:359px){.c-c,.c-d{padding-top:20px!important}.c-e{padding-top:16px!important}.c-dig{height:32px!important}.cartao-nome{font-size:14px!important}}' +
    '@media (prefers-color-scheme:dark){' + escuro + '}' + escuroOutlook +
    'u + .body .gm-screen{background:#000;mix-blend-mode:screen}u + .body .gm-diff{background:#000;mix-blend-mode:difference}' +
    '</style></head><body class="body" style="margin:0;padding:0">' + conteudo + '</body></html>';
}

/** Welcome email: plain text for old clients, HTML for everyone else. The payment block comes from Script properties. */
function boasVindas(proprio, numero, completo) {
  // MBWAY, MbWay or MB_WAY: the property name is forgiving, the value is what matters
  const mbway = clean(P.getProperty('MBWAY') || P.getProperty('MbWay') || P.getProperty('MB_WAY')), iban = clean(P.getProperty('IBAN')), livre = clean(P.getProperty('TEXTO_PAGAMENTO'));
  const formas = [];
  if (mbway) formas.push(['MB WAY', mbway]);
  if (iban) formas.push(['Transferência', iban + '<br>em nome da ' + NOME]);
  formas.push(['Em mão', 'a qualquer membro da Direção, em Alvoco']);
  const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const p = t => '<p style="margin:0 0 16px">' + t + '</p>';
  const linhas = formas.map(([k, v]) => '<tr><td style="padding:10px 16px 10px 0;vertical-align:top;font-weight:600;white-space:nowrap">' + k + '</td><td style="padding:10px 0;vertical-align:top">' + v + '</td></tr>').join('');
  const pagamento = livre ? p(esc(livre)) :
    p('Para concluir a inscrição, falta a joia, de <b>10 €</b>, que inclui a quota do ano em que entras. Nos anos seguintes, a quota é de <b>5 €</b>. Podes pagar de uma destas formas:') +
    '<table role="presentation" class="linha" style="border-collapse:collapse;width:100%;margin:0 0 16px;border-top:1px solid #d6dccf">' + linhas.replace(/<tr>/g, '<tr style="border-bottom:1px solid #d6dccf">') + '</table>' +
    p('Na descrição do pagamento, indica por favor o número de sócio, <b>' + String(numero).padStart(3, '0') + '</b>.');
  const html = documentoEmail('<div class="fundo" style="background:#eceee6;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#14201a;font-size:16px;line-height:1.55">' +
    '<div class="folha" style="max-width:520px;margin:0 auto;background:#f6f8f3;padding:32px 28px">' +
    cartao(completo, numero) +
    p('Olá, ' + esc(proprio) + '.') +
    p('Recebemos o teu pedido de inscrição. O teu número de sócio é o <b>' + String(numero).padStart(3, '0') + '</b>. É teu a partir de hoje e não muda.') +
    pagamento +
    p('A joia paga-se até 30 dias depois do pedido. Quando a recebermos, confirmamos por email e enviamos o recibo.') +
    p('Obrigado por caminhares connosco.') +
    '<p class="assin" style="margin:24px 0 0;font-size:14px;color:#4b5a50">' + NOME + '<br>Alvoco das Várzeas</p></div></div>');
  const texto = 'Olá, ' + proprio + '.\n\nRecebemos o teu pedido de inscrição. O teu número de sócio é o ' + String(numero).padStart(3, '0') + '. É teu a partir de hoje e não muda.\n\n' +
    (livre || ('Para concluir a inscrição, falta a joia, de 10 €, que inclui a quota do ano em que entras. Nos anos seguintes, a quota é de 5 €. Podes pagar de uma destas formas:\n\n' + formas.map(([k, v]) => k + ': ' + v.replace('<br>', ', ')).join('\n') +
    '\n\nNa descrição do pagamento, indica por favor o número de sócio, ' + String(numero).padStart(3, '0') + '.')) +
    '\n\nA joia paga-se até 30 dias depois do pedido. Quando a recebermos, confirmamos por email e enviamos o recibo.\n\nObrigado por caminhares connosco.\n\n' + NOME + '\nAlvoco das Várzeas';
  return { assunto: 'O teu número de sócio é o ' + String(numero).padStart(3, '0'), texto, html };
}

/** Sends you samples of the board emails. Nothing is saved. */
function testarEmailsDirecao() {
  const para = Session.getActiveUser().getEmail();
  GmailApp.sendEmail(para, '[teste] Nova inscrição n.º 045: Teste Site', 'Exemplo.', { name: NOME, htmlBody: emailDirecao({ titulo: 'Nova inscrição n.º 045',
    antes: ['Teste Site inscreveu-se no site.'], campos: [['Email', 'teste@exemplo.pt'], ['Localidade', 'Alvoco das Várzeas'], ['Pagamento', 'MB WAY']],
    depois: ['Quando a joia entrar, marca o visto em <b>Joia</b> no Notion. O recibo e o email de boas-vindas saem sozinhos.'], botao: { texto: 'Abrir no Notion', url: 'https://www.notion.so' } }) });
  GmailApp.sendEmail(para, '[teste] Mensagem do site: Dúvida, de Teste Site', 'Exemplo.', { name: NOME, htmlBody: emailDirecao({ titulo: 'Mensagem do site: Dúvida',
    campos: [['De', 'Teste Site'], ['Email', 'teste@exemplo.pt']], mensagem: 'Bom dia.\nIsto é uma mensagem de teste.', depois: ['Para responder, basta responder a este email.'],
    botao: { texto: 'Abrir no Notion', url: 'https://www.notion.so' } }) });
}

/** Run this from the editor to see the welcome email in your own inbox. No record in Notion. */
function testarEmail() {
  const m = boasVindas('Teste', 45, 'Teste Site');
  GmailApp.sendEmail(Session.getActiveUser().getEmail(), '[teste] ' + m.assunto, m.texto, { name: NOME, htmlBody: m.html });
}

/** The next member number: one more than the highest ever given. Numbers are never reused. */
function proximoNumero() {
  const r = notion('databases/' + P.getProperty('DB_SOCIOS') + '/query', { page_size: 1,
    filter: { property: COL_NUMERO, number: { is_not_empty: true } },
    sorts: [{ property: COL_NUMERO, direction: 'descending' }] });
  return (r.results.length ? r.results[0].properties[COL_NUMERO].number : 0) + 1;
}

/** Run this from the editor after filling the Script properties. It only reads: no record, no email. */
function testarLigacao() {
  console.log('Próximo número de sócio: ' + proximoNumero());
}

function notion(path, payload, method) {
  const opt = { method: method || 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + P.getProperty('NOTION_TOKEN'), 'Notion-Version': '2022-06-28' } };
  if (payload) opt.payload = JSON.stringify(payload);
  const res = UrlFetchApp.fetch('https://api.notion.com/v1/' + path, opt);
  const body = JSON.parse(res.getContentText());
  if (res.getResponseCode() >= 300) throw new Error('Notion ' + res.getResponseCode() + ': ' + (body.message || ''));
  return body;
}

function nascimento(d) {
  const y = +d.ano, m = +d.mes, day = +d.dia;
  if (!y || !m || !day) return null;
  const dt = new Date(Date.UTC(y, m - 1, day));
  if (dt.getUTCMonth() !== m - 1 || y < 1900 || dt > new Date()) return null;
  return { start: Utilities.formatDate(dt, 'UTC', 'yyyy-MM-dd') };
}

const hoje = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
// Notion caps a rich text item at 2000 characters.
const txt = v => ({ rich_text: clean(v) ? [{ text: { content: String(v).trim().slice(0, 1900) } }] : [] });
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
