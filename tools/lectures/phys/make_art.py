import pathlib
D = pathlib.Path(__file__).parent / 'art'
INK, RED, AUX, BG = '#1F0C00', '#B3141D', '#6B4A33', '#FFF8EA'
FONT = 'Golos Text, Arial, sans-serif'
def svg(w, h, body):
    defs = ('<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="%s"/></marker>'
            '<marker id="r" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="%s"/></marker></defs>') % (INK, RED)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d"><rect width="100%%" height="100%%" fill="%s"/>%s<g font-family="%s" font-size="24" fill="%s">%s</g></svg>' % (w, h, BG, defs, FONT, INK, body))
def ar(x1, y1, x2, y2, c=INK, w=3, m='a', dash=''):
    return '<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="%g" marker-end="url(#%s)"%s/>' % (x1, y1, x2, y2, c, w, m, (' stroke-dasharray="%s"' % dash) if dash else '')
def ln(x1, y1, x2, y2, c=INK, w=2.5, dash=''):
    return '<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="%g"%s/>' % (x1, y1, x2, y2, c, w, (' stroke-dasharray="%s"' % dash) if dash else '')
def tx(x, y, s, c=INK, size=24, anchor='middle', it=False):
    import re as _re
    s = _re.sub('(\\S)\u20d7', '<tspan font-weight="700">\\1</tspan>', s.replace('⟂', '⊥'))
    return '<text x="%g" y="%g" fill="%s" font-size="%d" text-anchor="%s"%s>%s</text>' % (x, y, c, size, anchor, ' font-style="italic"' if it else '', s)
def circ(x, y, r, c=INK, fill='none', w=2.5, dash=''):
    return '<circle cx="%g" cy="%g" r="%g" stroke="%s" fill="%s" stroke-width="%g"%s/>' % (x, y, r, c, fill, w, (' stroke-dasharray="%s"' % dash) if dash else '')
def charge(x, y, sign, r=17):
    return circ(x, y, r, RED if sign == '+' else INK, BG, 3) + tx(x, y + 8, sign, RED if sign == '+' else INK, 26)
A = {}
# нормальное ускорение
b = circ(150, 200, 120, AUX, 'none', 2)
b += ln(150, 200, 109, 87, AUX, 2, '7 6') + ln(150, 200, 191, 87, AUX, 2, '7 6')
b += circ(150, 200, 4, INK, INK) + tx(150, 232, 'O')
b += '<path d="M136 162 A40 40 0 0 1 164 162" fill="none" stroke="%s" stroke-width="2.5"/>' % RED + tx(150, 150, 'Δφ', RED, 22)
b += tx(116, 160, 'R', AUX, 22, it=True)
b += circ(109, 87, 5, INK, INK) + circ(191, 87, 5, INK, INK) + tx(92, 80, 'A') + tx(207, 80, 'B')
b += ar(109, 87, 194, 56) + tx(190, 44, 'v⃗₁') + ar(191, 87, 276, 118) + tx(296, 128, 'v⃗₂')
b += circ(420, 150, 5, INK, INK)
b += ar(420, 150, 505, 119) + ar(420, 150, 505, 181) + ar(505, 119, 505, 178, RED, 3.5, 'r')
b += tx(462, 112, 'v⃗₁') + tx(462, 208, 'v⃗₂') + tx(542, 158, 'Δv⃗', RED)
b += '<path d="M450 139 A32 32 0 0 1 450 161" fill="none" stroke="%s" stroke-width="2.5"/>' % RED + tx(400, 158, 'Δφ', RED, 22, 'end')
b += tx(460, 290, '|Δv⃗| ≈ v·Δφ,  Δv⃗ → к центру', INK, 22)
A['p1-an'] = svg(600, 330, b)
# стержень
b = '<rect x="80" y="140" width="440" height="20" rx="4" fill="#E9D5B5" stroke="%s" stroke-width="2.5"/>' % INK
b += ln(300, 50, 300, 260, AUX, 2.5, '9 7') + tx(300, 40, 'ось', AUX, 22)
b += '<rect x="410" y="140" width="22" height="20" fill="%s"/>' % RED + tx(421, 128, 'dx', RED, 22)
b += ar(300, 200, 418, 200) + tx(359, 228, 'x', INK, 24, it=True)
b += tx(80, 190, '−l/2', AUX, 22) + tx(520, 190, 'l/2', AUX, 22) + tx(312, 128, '0', AUX, 20, 'start')
b += tx(300, 300, 'dm = (m/l)·dx,   dI = x²·dm', INK, 23)
A['p1-rod'] = svg(600, 330, b)
# два заряда
b = ln(150, 380, 410, 380, AUX, 2, '6 6') + ln(150, 380, 280, 155, AUX, 2, '6 6') + ln(410, 380, 280, 155, AUX, 2, '6 6')
b += charge(150, 380, '+') + charge(410, 380, '−') + tx(150, 418, 'q₁ > 0') + tx(410, 418, 'q₂ < 0')
b += circ(280, 155, 5, INK, INK) + tx(262, 150, 'A', INK, 24, 'end')
b += ar(280, 155, 335, 60) + tx(352, 58, 'E⃗₁', INK, 24, 'start') + ar(280, 155, 335, 250) + tx(352, 262, 'E⃗₂', INK, 24, 'start')
b += ln(335, 60, 390, 155, AUX, 1.5, '4 5') + ln(335, 250, 390, 155, AUX, 1.5, '4 5')
b += ar(280, 155, 390, 155, RED, 4, 'r') + tx(402, 162, 'E⃗', RED, 26, 'start')
b += '<path d="M302 118 A42 42 0 0 1 302 192" fill="none" stroke="%s" stroke-width="2"/>' % AUX + tx(318, 160, '120°', AUX, 20, 'start')
A['p2-two'] = svg(600, 440, b)
# гауссова сфера
b = circ(200, 180, 70, INK, '#F3E2C6', 3) + ''.join(tx(200 + 52 * c, 180 + 52 * s + 8, '+', RED, 24) for c, s in [(1, 0), (-1, 0), (0, 1), (0, -1), (.7, .7), (-.7, .7), (.7, -.7), (-.7, -.7)])
b += circ(200, 180, 140, RED, 'none', 2.5, '10 7') + tx(200, 186, 'q', INK, 26, it=True)
b += ar(200, 180, 250, 130, AUX, 2) + tx(238, 122, 'R', AUX, 22, it=True)
b += ln(200, 180, 60, 180, RED, 2) + tx(118, 172, 'r', RED, 24, it=True)
for c, s in [(1, 0), (0, -1), (0, 1), (.7, -.7), (.7, .7)]:
    b += ar(200 + 140 * c, 180 + 140 * s, 200 + 185 * c, 180 + 185 * s, INK, 3)
b += tx(395, 186, 'E⃗', INK, 26, 'start') + tx(470, 70, 'E·4πr² = q/ε₀', INK, 22) + tx(470, 300, 'внутри: E = 0', INK, 22)
A['p2-gsphere'] = svg(560, 360, b)
# гауссов цилиндр
b = '<rect x="30" y="160" width="500" height="40" rx="6" fill="#F3E2C6" stroke="%s" stroke-width="3"/>' % INK + ''.join(tx(70 + 55 * i, 188, '+', RED, 24) for i in range(9))
b += '<path d="M190 100 L370 100 M190 260 L370 260" stroke="%s" stroke-width="2.5" stroke-dasharray="10 7"/>' % RED
b += '<ellipse cx="190" cy="180" rx="22" ry="80" fill="none" stroke="%s" stroke-width="2.5" stroke-dasharray="10 7"/>' % RED
b += '<ellipse cx="370" cy="180" rx="22" ry="80" fill="none" stroke="%s" stroke-width="2.5" stroke-dasharray="10 7"/>' % RED
for x in (230, 280, 330):
    b += ar(x, 100, x, 50) + ar(x, 260, x, 310)
b += tx(345, 44, 'E⃗', INK, 26, 'start') + tx(280, 336, 'h', RED, 24, it=True) + ln(190, 322, 370, 322, RED, 2)
b += ar(410, 180, 410, 103, AUX, 2) + tx(422, 148, 'r', AUX, 24, 'start', it=True) + tx(500, 236, 'λ', RED, 26, it=True)
b += tx(280, 26, 'E·2πrh = λh/ε₀', INK, 22)
A['p2-gcyl'] = svg(560, 350, b)
# гауссов цилиндр через плоскость
b = '<rect x="250" y="30" width="20" height="300" fill="#F3E2C6" stroke="%s" stroke-width="3"/>' % INK + ''.join(tx(260, 60 + 40 * i, '+', RED, 22) for i in range(7))
b += '<path d="M150 135 L370 135 M150 225 L370 225" stroke="%s" stroke-width="2.5" stroke-dasharray="10 7"/>' % RED
b += '<ellipse cx="150" cy="180" rx="16" ry="45" fill="none" stroke="%s" stroke-width="2.5" stroke-dasharray="10 7"/>' % RED
b += '<ellipse cx="370" cy="180" rx="16" ry="45" fill="none" stroke="%s" stroke-width="2.5" stroke-dasharray="10 7"/>' % RED
b += ar(150, 180, 70, 180, INK, 3.5) + ar(370, 180, 450, 180, INK, 3.5) + tx(86, 168, 'E⃗') + tx(436, 168, 'E⃗')
b += tx(150, 255, 'S', RED, 24, it=True) + tx(370, 255, 'S', RED, 24, it=True) + tx(300, 345, 'σ', RED, 26, it=True)
b += tx(260, 24, '2ES = σS/ε₀', INK, 22)
A['p2-gplane'] = svg(520, 360, b)
# силовые линии и эквипотенциали
b = ''.join(circ(200, 190, r, RED, 'none', 2.5, '9 7') for r in (60, 110, 160))
import math
for k in range(8):
    a = k * math.pi / 4
    b += ar(200 + 22 * math.cos(a), 190 + 22 * math.sin(a), 200 + 175 * math.cos(a), 190 + 175 * math.sin(a), INK, 2.5)
b += charge(200, 190, '+')
b += '<path d="M310 190 L310 178 L322 178" fill="none" stroke="%s" stroke-width="2"/>' % INK
b += tx(268, 128, 'φ₁', RED, 22) + tx(306, 98, 'φ₂', RED, 22) + tx(340, 64, 'φ₃', RED, 22)
b += tx(500, 150, 'φ₁ > φ₂ > φ₃', RED, 22) + tx(500, 200, 'линии E⃗ ⟂', INK, 22) + tx(500, 230, 'эквипотенциалям', INK, 22)
A['p2-equip'] = svg(620, 380, b)
# диполь
b = ln(40, 170, 580, 170, AUX, 1.5, '6 6') + charge(120, 170, '−') + charge(200, 170, '+')
b += ar(120, 120, 200, 120, RED, 3, 'r') + tx(160, 108, 'p⃗ = ql⃗', RED, 22)
b += ln(120, 215, 200, 215, AUX, 1.5) + tx(160, 240, 'l', AUX, 22, it=True)
b += circ(450, 170, 5, INK, INK) + tx(450, 205, 'A')
b += ar(450, 150, 560, 150, INK, 3) + tx(540, 136, 'E⃗₊') + ar(450, 190, 395, 190, INK, 3) + tx(405, 222, 'E⃗₋')
b += ln(160, 270, 450, 270, AUX, 1.5) + ln(160, 262, 160, 278, AUX, 1.5) + ln(450, 262, 450, 278, AUX, 1.5) + tx(305, 296, 'r', AUX, 22, it=True)
b += tx(310, 40, 'E = E₊ − E₋ ≈ 2p/(4πε₀r³)', INK, 22)
A['p2-dip'] = svg(620, 320, b)
# виды диэлектриков
b = tx(110, 34, 'неполярный', INK, 22) + tx(330, 34, 'полярный', INK, 22) + tx(550, 34, 'ионный', INK, 22)
b += tx(14, 120, 'E = 0', AUX, 20, 'start') + tx(14, 290, 'E⃗ ≠ 0', RED, 20, 'start')
b += circ(110, 115, 40, AUX, '#E9D5B5', 2) + circ(110, 115, 6, RED, RED)
b += '<ellipse cx="95" cy="285" rx="44" ry="38" fill="#E9D5B5" stroke="%s" stroke-width="2"/>' % AUX + circ(122, 285, 6, RED, RED)
b += ar(95, 335, 125, 335, RED, 2.5, 'r') + tx(110, 360, 'p⃗', RED, 20)
for (x, y, a) in [(290, 90, 30), (360, 95, 200), (300, 140, 290), (365, 145, 120)]:
    dx, dy = 20 * math.cos(math.radians(a)), 20 * math.sin(math.radians(a))
    b += ar(x - dx, y - dy, x + dx, y + dy, INK, 2.5)
for (x, y) in [(300, 265), (365, 265), (300, 310), (365, 310)]:
    b += ar(x - 20, y, x + 20, y, INK, 2.5)
for i in range(3):
    for j in range(3):
        s = '+' if (i + j) % 2 == 0 else '−'
        x, y = 510 + 40 * i, 80 + 36 * j
        b += tx(x, y + 8, s, RED if s == '+' else INK, 24)
        sh = 6 if s == '+' else -6
        b += tx(x + sh, 250 + 36 * j + 8, s, RED if s == '+' else INK, 24)
b += ar(470, 375, 640, 375, RED, 3, 'r') + tx(660, 382, 'E⃗', RED, 22, 'start') + ln(225, 50, 225, 370, AUX, 1, '4 6') + ln(445, 50, 445, 370, AUX, 1, '4 6')
A['p2-diel'] = svg(700, 400, b)
# правило знаков Кирхгофа
b = '<path d="M100 80 L230 80 M370 80 L500 80 L500 180 M500 240 L500 330 L370 330 M230 330 L100 330 L100 240 M100 180 L100 80" fill="none" stroke="%s" stroke-width="3"/>' % INK
b += '<rect x="230" y="62" width="140" height="36" fill="%s" stroke="%s" stroke-width="3"/>' % (BG, INK) + tx(300, 54, 'R₁', INK, 22)
b += '<rect x="230" y="312" width="140" height="36" fill="%s" stroke="%s" stroke-width="3"/>' % (BG, INK) + tx(300, 378, 'R₂', INK, 22)
b += ln(70, 180, 130, 180, INK, 3) + ln(85, 240, 115, 240, INK, 7) + tx(60, 172, '+', RED, 24, 'end') + tx(60, 250, '−', INK, 24, 'end') + tx(40, 214, 'ℰ₁', INK, 24, 'end')
b += ln(470, 180, 530, 180, INK, 3) + ln(485, 240, 515, 240, INK, 7) + tx(540, 172, '+', RED, 24, 'start') + tx(540, 250, '−', INK, 24, 'start') + tx(560, 214, 'ℰ₂', INK, 24, 'start')
b += ar(150, 80, 200, 80, RED, 3, 'r') + tx(175, 112, 'I', RED, 24, it=True)
b += '<path d="M260 200 A45 45 0 1 1 300 250" fill="none" stroke="%s" stroke-width="3" marker-end="url(#r)"/>' % RED + tx(300, 214, 'обход', RED, 20)
b += tx(300, 420, '+ℰ₁ − ℰ₂ = IR₁ + IR₂', INK, 23)
A['p2-kirch'] = svg(600, 440, b)
for k, v in A.items():
    (D / (k + '.svg')).write_text(v)
print(len(A), max(len(v) for v in A.values()))
