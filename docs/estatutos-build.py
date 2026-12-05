import pathlib
H=pathlib.Path(__file__).parent
logo=(H/'logo-h.svg').read_text().replace('<svg ','<svg class="logo" ',1)
A=[
('Artigo 1.º','Denominação, sede e duração',['<ol><li>A associação, sem fins lucrativos, adota a denominação “ASSOCIAÇÃO ALVÔCO A RECORDAR” e tem sede na Avenida da Sobreira, n.º 19, freguesia de Alvôco das Várzeas, concelho de Oliveira do Hospital.</li><li>A associação tem o número de pessoa coletiva 516 877 470.</li></ol>']),
('Artigo 2.º','Fim',['<p>A associação tem como fim a prática de atividades de caráter recreativo relacionado com poesia, literatura, história, cinema, fotografia, música, arte e prática de determinados ofícios; atividades de produção e apresentação de espetáculos, como teatro, circo, música, dança, ópera, entre outros; realização de eventos em salas de espetáculo ou ao ar livre para o público em geral, incluindo atividades de artistas individuais, de ranchos folclóricos e de grupos corais; desenvolvimento de atividades relacionadas com a defesa do ambiente e com o movimento ecológico em geral; atividades relacionadas com todo o tipo de informação, comunicação e representação, defendendo causas e interesses públicos através da sensibilização pública, fomentando relacionamento social dos seus associados e comunidade em geral.</p>']),
('Artigo 3.º','Receitas',['<p>Constituem receitas da associação, designadamente:</p><ol class="al"><li>a joia inicial paga pelos sócios;</li><li>o produto das quotizações fixadas pela assembleia geral;</li><li>os rendimentos dos bens próprios da associação e as receitas das atividades sociais;</li><li>as liberalidades aceites pela associação;</li><li>os subsídios que lhe sejam atribuídos.</li></ol>']),
('Artigo 4.º','Órgãos',['<ol><li>São órgãos da associação a assembleia geral, a direção e o conselho fiscal.</li><li>O mandato dos titulares dos órgãos sociais é de dois anos.</li></ol>']),
('Artigo 5.º','Assembleia geral',['<ol><li>A assembleia geral é constituída por todos os associados no pleno gozo dos seus direitos.</li><li>A competência da assembleia geral e a forma do seu funcionamento são os estabelecidos no Código Civil, designadamente no artigo 170.º, e nos artigos 172.º a 179.º.</li><li>A mesa da assembleia geral é composta por três associados, um presidente e dois secretários, competindo-lhes dirigir as reuniões da assembleia e lavrar as respetivas atas.</li></ol>']),
('Artigo 6.º','Direção',['<ol><li>A direção, eleita em assembleia geral, é composta por três associados.</li><li>À direção compete a gerência social, administrativa e financeira da associação, e representar a associação em juízo e fora dele.</li><li>A forma do seu funcionamento é a estabelecida no artigo 171.º do Código Civil.</li><li>A associação obriga-se com a intervenção de duas assinaturas.</li></ol>']),
('Artigo 7.º','Conselho fiscal',['<ol><li>O conselho fiscal, eleito em assembleia geral, é composto por três associados.</li><li>Ao conselho fiscal compete fiscalizar os atos administrativos e financeiros da direção, fiscalizar as suas contas e relatórios, e dar parecer sobre os atos que impliquem aumento das despesas ou diminuição das receitas.</li><li>A forma do seu funcionamento é a estabelecida no artigo 171.º do Código Civil.</li></ol>']),
('Artigo 8.º','Admissão e exclusão',['<p>As condições de admissão e exclusão dos associados, suas categorias, direitos e obrigações, constarão de regulamento a aprovar pela assembleia geral.</p>']),
('Artigo 9.º','Extinção. Destino dos bens',['<p>Extinta a associação, o destino dos bens que integrarem o património social, que não estejam afetados a fim determinado e que não lhe tenham sido doados ou deixados com algum encargo, será objeto de deliberação dos associados.</p>']),
]
arts=''.join(f'<section class="art"><h2><span>{n}</span>{t}</h2><div>{"".join(b)}</div></section>' for n,t,b in A)
html=f'''<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>Estatutos da Associação Alvôco a Recordar</title>
<meta name="author" content="Associação Alvôco a Recordar"><meta name="subject" content="Estatutos, documento complementar à escritura de constituição de 27 de maio de 2022">
<style>
@font-face{{font-family:Exo;font-weight:800;src:url(exo-latin-800-normal.woff2)}}
@font-face{{font-family:Inst;font-weight:400;src:url(instrument-sans-latin-400-normal.woff2)}}
@font-face{{font-family:Inst;font-weight:600;src:url(instrument-sans-latin-600-normal.woff2)}}
@page{{size:A4;margin:20mm 18mm 18mm}}
@page:first{{margin-top:14mm}}
*{{box-sizing:border-box;margin:0;padding:0}}
:root{{--g:#476949;--ink:#1f2a22;--mut:#5b6a60;--rule:#b9c4bb}}
body{{font-family:Inst,sans-serif;color:var(--ink);font-size:10.5pt;line-height:1.55;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
header{{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:5mm;border-bottom:1.2pt solid var(--g)}}
.logo{{height:15mm;width:auto;color:var(--g)}}
.hd{{text-align:right;font-size:8pt;color:var(--mut);line-height:1.5}}
h1{{font-family:Exo;font-weight:800;color:var(--g);font-size:30pt;line-height:1;margin:9mm 0 3mm;text-transform:uppercase;letter-spacing:-.01em}}
.lead{{color:var(--mut);font-size:9.5pt;max-width:150mm;margin-bottom:8mm}}
.art{{display:grid;grid-template-columns:42mm 1fr;gap:6mm;padding:5mm 0;border-top:.6pt solid var(--rule);break-inside:avoid}}
.art h2{{font-family:Exo;font-weight:800;color:var(--g);font-size:11.5pt;line-height:1.2;display:flex;flex-direction:column;gap:1mm}}
.art h2 span{{font-family:Inst;font-weight:600;font-size:8pt;letter-spacing:.06em;text-transform:uppercase;color:var(--mut)}}
.art ol{{padding-left:5.5mm}}.art li{{margin-bottom:1.6mm;padding-left:1mm}}
.art ol.al{{list-style:lower-alpha}}
.art p+ol{{margin-top:2mm}}
.note{{margin-top:8mm;padding-top:4mm;border-top:1.2pt solid var(--g);font-size:8.5pt;color:var(--mut)}}
</style></head><body>
<header>{logo}<div class="hd">Associação Alvôco a Recordar<br>NIPC 516 877 470<br>Av. da Sobreira 19, 3400-302 Alvoco das Várzeas</div></header>
<h1>Estatutos</h1>
<p class="lead">Estatutos da Associação Alvôco a Recordar, constituída por escritura de 27 de maio de 2022 no Cartório Notarial de Oliveira do Hospital (livro de notas n.º 121, folhas 79), de que fazem parte como documento complementar.</p>
{arts}
<p class="note">Transcrição fiel do documento complementar à escritura de constituição. Em caso de dúvida, prevalece o original, que a Direção guarda e mostra a qualquer sócio que o peça.</p>
</body></html>'''
(H/'estatutos.html').write_text(html)
