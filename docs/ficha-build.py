#!/usr/bin/env python3
"""Ficha de inscrição em papel, Alvôco a Recordar. Mesmos campos do formulário do site."""
import pathlib
H = pathlib.Path(__file__).parent
logo = (H / 'logo-h.svg').read_text().replace('<svg ', '<svg class="logo" ', 1)

def f(label, w='1', note=''):
    n = f'<span class="nt">{note}</span>' if note else ''
    return f'<div class="f" style="flex:{w}"><span class="lb">{label}{n}</span><span class="ln"></span></div>'

def row(*cells):
    return '<div class="r">' + ''.join(cells) + '</div>'

def box(t):
    return f'<label class="ck"><span class="bx"></span><span>{t}</span></label>'

html = f'''<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>Ficha de inscrição de sócio, Alvôco a Recordar</title>
<style>
@font-face{{font-family:Exo;font-weight:800;src:url(exo-latin-800-normal.woff2)}}
@font-face{{font-family:Inst;font-weight:400;src:url(instrument-sans-latin-400-normal.woff2)}}
@font-face{{font-family:Inst;font-weight:600;src:url(instrument-sans-latin-600-normal.woff2)}}
@page{{size:A4;margin:0}}
*{{box-sizing:border-box;margin:0;padding:0}}
:root{{--g:#476949;--ink:#1f2a22;--mut:#5b6a60;--rule:#b9c4bb}}
body{{font-family:Inst,sans-serif;color:var(--ink);font-size:9.5pt;line-height:1.4;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
.pg{{width:210mm;height:297mm;padding:11mm 16mm 10mm;display:flex;flex-direction:column}}
header{{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:5mm;border-bottom:1.2pt solid var(--g)}}
.logo{{height:15mm;width:auto;color:var(--g)}}
.hd{{text-align:right;font-size:8pt;color:var(--mut);line-height:1.5}}
h1{{font-family:Exo;font-weight:800;color:var(--g);font-size:24pt;line-height:1;letter-spacing:-.01em;margin:5mm 0 1.5mm}}
.lead{{color:var(--mut);max-width:150mm}}
h2{{font-family:Exo;font-weight:800;color:var(--g);font-size:11pt;margin:3.8mm 0 0;display:flex;gap:3mm;align-items:baseline}}
h2 i{{font-style:normal;font-family:Inst;font-weight:600;font-size:8pt;color:var(--mut)}}
.r{{display:flex;gap:6mm}}
.f{{display:flex;flex-direction:column;min-width:0;margin-top:2.2mm}}
.lb{{font-size:7.5pt;font-weight:600;letter-spacing:.02em;text-transform:uppercase;color:var(--mut)}}
.nt{{text-transform:none;letter-spacing:0;font-weight:400;margin-left:1.5mm}}
.ln{{display:block;height:6.3mm;border-bottom:.6pt solid var(--rule)}}
.ck{{display:flex;gap:2.5mm;align-items:flex-start;margin-top:2.6mm}}
.bx{{flex:none;width:3.6mm;height:3.6mm;border:.8pt solid var(--g);border-radius:.6mm;margin-top:.35mm}}
.opts{{display:flex;gap:8mm}}
.opts .ck{{margin-top:2.4mm}}
.pay{{margin-top:2mm;color:var(--mut)}}
.pay b{{color:var(--ink)}}
.sig{{display:flex;gap:6mm;margin-top:2mm}}.sig .ln{{height:9mm}}
.dir{{border:.8pt solid var(--g);border-radius:2mm;padding:3mm 5mm 3.5mm}}
.dir h3{{font-family:Exo;font-weight:800;color:var(--g);font-size:9pt}}
.dir .r{{gap:5mm}}
.dir .f{{margin-top:2.2mm}}
.dir .ln{{height:6mm}}
.dir .ck{{margin-top:3.2mm;white-space:nowrap}}
.tipo{{display:flex;gap:10mm;margin-top:4mm;padding:2.5mm 0;border-top:.6pt solid var(--rule);border-bottom:.6pt solid var(--rule)}}
.tipo .ck{{margin:0;align-items:flex-end}}.ln.sm{{width:18mm;height:4mm;display:inline-block}}
.mn .lb{{text-transform:none;letter-spacing:0}}.sig.mn .ln{{height:7mm}}
.rgpd{{margin-top:2.4mm;margin-bottom:3mm;font-size:7.3pt;line-height:1.45;color:var(--mut)}}
footer{{margin-top:2.5mm;font-size:7.5pt;color:var(--mut);display:flex;justify-content:space-between}}
</style></head><body><div class="pg">
<header>{logo}<div class="hd">Associação Alvôco a Recordar<br>NIF 516877470<br>Av. da Sobreira 19, 3400-302 Alvoco das Várzeas<br>alvocoarecordar@gmail.com</div></header>
<h1>Ficha de inscrição de sócio</h1>
<p class="lead">Preenche em maiúsculas e entrega a um membro da Direção, ou envia uma fotografia para alvocoarecordar@gmail.com. Também te podes inscrever no site, no botão Ser sócio.</p>

<div class="tipo">{box('Nova inscrição')}<label class="ck"><span class="bx"></span><span>Atualização de dados, já sou sócio n.º</span><span class="ln sm"></span></label></div>

<h2>Quem és</h2>
{row(f('Nome completo, como aparece no cartão de cidadão'))}
{row(f('Data de nascimento', '1'), f('Natural de', '1.6'), f('NIF', '1.2', 'opcional, para o recibo'))}

<h2>Onde te encontramos</h2>
{row(f('Email', '3'), f('Telemóvel', '2'))}
{row(f('Morada', '1'))}
{row(f('Código postal', '1'), f('Localidade', '2'), f('País', '1.2', 'se não for Portugal'))}

<h2>Pagamento <i>joia de 10 € no ano em que entras, quota de 10 € em cada ano seguinte</i></h2>
<div class="opts">{box('MB WAY')}{box('Transferência bancária')}{box('Em mão, em Alvoco')}</div>
<p class="pay">Os dados para pagar seguem por email ou são dados pela Direção. A inscrição fica ativa quando a joia é paga.</p>

<h2>Declaração</h2>
{box('Quero ser sócio da Associação Alvôco a Recordar e comprometo-me a pagar a joia de inscrição e a quota anual.')}
{box('Li a Política de Privacidade da associação (no site, ou em papel a pedido) e sei que a associação usa estes dados para gerir a minha inscrição e avisar-me das atividades.')}
<div class="sig">{f('Data', '1')}{f('Assinatura', '3')}</div>
<div class="sig mn">{f('Menor de 18 anos: nome de quem tem o poder paternal', '2.2')}{f('Assinatura', '1.8')}</div>
<p class="rgpd">A Associação Alvôco a Recordar (NIPC 516877470) usa estes dados só para gerir a tua inscrição e as quotas, convocar-te para as assembleias e avisar-te das atividades, por email, SMS ou WhatsApp. Guardamo-los enquanto fores sócio; depois, só o que a lei exige para as contas. Não os cedemos a ninguém. Podes pedir para os ver, corrigir ou apagar em alvocoarecordar@gmail.com. Tudo explicado na Política de Privacidade, no site.</p>
<div style="flex:1"></div>

<div class="dir"><h3>A preencher pela Direção</h3>
{row(f('N.º de sócio', '0.8'), f('Admissão aprovada em', '1.3'), f('Joia recebida em', '1.3'), f('Recebido por', '1.6'))}
<div class="r">{f('Inscrito no site em', '1.2')}{f('Por', '1.2')}{f('Assinatura da Direção', '1.6')}{box('Joia no Notion')}</div>
</div>
<footer><span>Associação cultural sem fins lucrativos</span><span>Ficha de inscrição e atualização de dados, versão de dezembro de 2026</span></footer>
</div></body></html>'''
(H / 'ficha.html').write_text(html)
