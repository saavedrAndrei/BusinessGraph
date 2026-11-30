#!/usr/bin/env python3
"""Generate the tall 'CEO view' Company Graph diagram (fictional data)."""
import sys
from html import escape

OUT = sys.argv[1]

# ---------- tokens ----------
PAPER = "#f5f5f5"; PAPER2 = "#ececec"; INK = "#2d3142"; MUTED = "#4f5d75"; SOFT = "#5a6580"
ACCENT = "#bf4520"; ACCENT_T = "rgba(191,69,32,0.08)"; LINK = "#2e5aa8"
RULE = "rgba(45,49,66,0.12)"; RULE2 = "rgba(45,49,66,0.22)"
SANS = "'Geist', system-ui, sans-serif"; MONO = "'Geist Mono', ui-monospace, monospace"
SERIF = "'Instrument Serif', serif"
W = 1200
COL_L, COL_R = 96, 920          # hierarchy column
RAIL_L, RAIL_R = 948, 1160      # right rail

svg = []
def a(s): svg.append(s)

def text(x, y, s, size=11, weight=400, fill=INK, family=SANS, anchor="start", ls=None, italic=False, opacity=None):
    extra = f' letter-spacing="{ls}"' if ls else ""
    if italic: extra += ' font-style="italic"'
    if opacity is not None: extra += f' opacity="{opacity}"'
    a(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" font-family="{family}" text-anchor="{anchor}"{extra}>{escape(s)}</text>')

def eyebrow(x, y, s, fill=MUTED, anchor="start", size=8):
    text(x, y, s.upper(), size=size, weight=500, fill=fill, family=MONO, anchor=anchor, ls="0.18em")

def box(x, y, w, h, kind="backend", rx=6, title=None):
    styles = {
        "backend": ("#ffffff", INK, "1", ""),
        "focal":   (ACCENT_T, ACCENT, "1.2", ""),
        "input":   ("rgba(79,93,117,0.10)", SOFT, "1", ""),
        "store":   ("rgba(45,49,66,0.05)", MUTED, "1", ""),
        "external":("rgba(45,49,66,0.03)", "rgba(45,49,66,0.30)", "1", ""),
        "optional":("rgba(45,49,66,0.02)", "rgba(45,49,66,0.30)", "1", ' stroke-dasharray="4,3"'),
        "dark":    (INK, INK, "1", ""),
    }
    f, s, sw, dash = styles[kind]
    t = f"<title>{escape(title)}</title>" if title else ""
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{f}" stroke="{s}" stroke-width="{sw}"{dash}>{t}</rect>')

def line(x1, y1, x2, y2, stroke=MUTED, sw=1.2, dash=None, marker=None, opacity=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    m = f' marker-end="url(#{marker})"' if marker else ""
    o = f' opacity="{opacity}"' if opacity else ""
    a(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{stroke}" stroke-width="{sw}"{d}{m}{o}/>')

def path(d, stroke=MUTED, sw=1.2, dash=None, marker=None, opacity=None, fill="none"):
    dd = f' stroke-dasharray="{dash}"' if dash else ""
    m = f' marker-end="url(#{marker})"' if marker else ""
    o = f' opacity="{opacity}"' if opacity else ""
    a(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{dd}{m}{o}/>')

def elbow_up(x1, y1, x2, y2, my=None, **kw):
    """From (x1,y1) going up to (x2,y2): vertical, horizontal, vertical with r=8 corners."""
    if abs(x1 - x2) < 1:
        line(x1, y1, x2, y2, **kw); return
    if my is None: my = (y1 + y2) / 2
    sx = 8 if x2 > x1 else -8
    d = (f"M {x1},{y1} V {my+8} Q {x1},{my} {x1+sx},{my} "
         f"H {x2-sx} Q {x2},{my} {x2},{my-8} V {y2}")
    path(d, **kw)

def band(y, label, sub=None):
    """Separator 44px above a layer whose nodes start at y; labels sit in the right rail."""
    line(40, y - 44, W - 40, y - 44, stroke=RULE2, sw=1)
    eyebrow(RAIL_L, y - 26, label)
    if sub: text(RAIL_L, y - 13, sub, size=8, fill=SOFT, family=MONO)

def person_icon(cx, y, fill=INK, opacity=1):
    # head + shoulders, ~22px tall
    a(f'<g opacity="{opacity}"><circle cx="{cx}" cy="{y+6}" r="5" fill="{fill}"/>'
      f'<path d="M {cx-9},{y+22} Q {cx-9},{y+13} {cx},{y+13} Q {cx+9},{y+13} {cx+9},{y+22} Z" fill="{fill}"/></g>')

def bar(x, y, w, frac, color, h=6, bg="rgba(45,49,66,0.08)"):
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="2" fill="{bg}"/>')
    a(f'<rect x="{x}" y="{y}" width="{max(2, w*frac):.1f}" height="{h}" rx="2" fill="{color}"/>')

# ---------- fictional data ----------
# agent tuple: (name, reused_from_commons)
TEAMS = [
    dict(id="grid", name="Grid Ops", dept="Delivery", project="outage", spend="$9.2k", saved="610h", people=[
        ("Ana", "FDE lead", [("spec-drafter", False), ("outage-triage", False)], True),
        ("Bruno", "FDE", [("pipeline-builder", True), ("test-runner", True), ("doc-writer", False)], True),
        ("Carla", "FDE", [("outage-triage", True)], True),
        ("Diego", "FDE", [], False),
    ]),
    dict(id="asset", name="Asset Health", dept="Delivery", project="asset", spend="$3.1k", saved="140h", people=[
        ("Elena", "FDE lead", [("sensor-mapper", False)], True),
        ("Felipe", "FDE", [("pipeline-builder", True), ("test-runner", True)], True),
    ]),
    dict(id="bed", name="Bed Flow", dept="Delivery", project="bed", spend="$7.4k", saved="520h", people=[
        ("Gabriela", "FDE lead", [("capacity-forecast", False), ("update-drafter", False)], True),
        ("Hugo", "FDE", [("test-runner", True)], False),
        ("Irene", "FDE", [("ui-builder", False), ("reviewer", False)], True),
    ]),
    dict(id="port", name="Port Planning", dept="Delivery", project="port", spend="$5.8k", saved="470h", people=[
        ("Javier", "FDE lead", [("schedule-optimizer", False), ("update-drafter", True)], True),
        ("Karla", "FDE", [("pipeline-builder", True)], True),
    ]),
    dict(id="plat", name="Platform", dept="Platform", project=None, spend="$12.5k", saved="400h", people=[
        ("Luis", "Platform eng", [("agent-registry", False), ("eval-harness", False), ("security-review", False)], True),
        ("Marta", "Platform eng", [("pipeline-builder", False), ("test-runner", False)], True),
    ]),
]
PROJECTS = {
    "outage": dict(name="Outage Response", client="volta", phase=2, status="On track", st="ok", roi="4.1×"),
    "asset":  dict(name="Asset Health", client="volta", phase=1, status="At risk · blocked", st="risk", roi="1.3×"),
    "bed":    dict(name="Bed Flow", client="mirabel", phase=1, status="Ahead 6 days", st="ok", roi="2.6×"),
    "port":   dict(name="Port Scheduling", client="kestrel", phase=2, status="On track", st="ok", roi="5.2×"),
}
CLIENTS = {
    "volta":   dict(name="Volta Grid", industry="Energy", rev=1.8, cost=1.1),
    "mirabel": dict(name="Mirabel Health", industry="Healthcare", rev=0.9, cost=0.7),
    "kestrel": dict(name="Kestrel Freight", industry="Logistics", rev=1.2, cost=0.6),
}

# ---------- layout: lanes, bottom-up ----------
AG = 12      # agent line spacing
PSLOT = 30   # person slot base width
TEAM_MIN = 140
TEAM_GAP = 12
x = COL_L
for t in TEAMS:
    widths = [PSLOT + AG * len(p[2]) for p in t["people"]]
    tw = max(sum(widths), TEAM_MIN)
    pad = (tw - sum(widths)) / 2
    px = x + pad
    t["px"] = []
    for wdt in widths:
        t["px"].append(px + 10)
        px += wdt
    t["x0"], t["x1"] = x, x + tw
    t["cx"] = x + tw / 2
    x += tw + TEAM_GAP
assert x - TEAM_GAP <= COL_R + 1, f"lanes overflow: {x}"

for pid, p in PROJECTS.items():
    t = next(t for t in TEAMS if t["project"] == pid)
    p["cx"] = t["cx"]
for cid, c in CLIENTS.items():
    xs = [p["cx"] for p in PROJECTS.values() if p["client"] == cid]
    c["cx"] = sum(xs) / len(xs)

# ---------- vertical plan ----------
Y_CEO = 40
Y_KPI = 248
Y_IND = 400
Y_CLI = 480
Y_PRJ = 652
Y_TEAM = 816
B_NEXT, B_NOW, B_DONE, B_END = 968, 1088, 1208, 1328
Y_HUM = 1352
Y_FOOT = 1468
H = 1680

# ---------- defs/background ----------
a(f'<rect width="{W}" height="{H}" fill="{PAPER}"/>')

# ===== 1. CEO band =====
eyebrow(40, 24, "Layer 1 · CEO cockpit · the whole company on one graph")
# Guide box (left)
box(40, Y_CEO + 8, 300, 168, "store")
eyebrow(56, Y_CEO + 30, "Ask the Guide")
text(56, Y_CEO + 52, "“Where would one more engineer", size=12, family=SERIF, italic=True)
text(56, Y_CEO + 68, "move the result most this month?”", size=12, family=SERIF, italic=True)
line(56, Y_CEO + 82, 324, Y_CEO + 82, stroke=RULE, sw=1)
text(56, Y_CEO + 100, "Asset Health: blocked 9 days on data", size=10, fill=INK)
text(56, Y_CEO + 114, "access. Unblocking it moves Volta Grid", size=10, fill=INK)
text(56, Y_CEO + 128, "margin more than any new hire.", size=10, fill=INK)
text(56, Y_CEO + 150, "evidence: lanes · ledger · 3 reports", size=8, fill=SOFT, family=MONO)
text(56, Y_CEO + 164, "answer is a suggestion, not a decision", size=8, fill=SOFT, family=MONO)

# CEO node (center)
CEO_X = 520
box(CEO_X, Y_CEO + 8, 160, 56, "dark")
person_icon(CEO_X + 26, Y_CEO + 24, fill=PAPER)
text(CEO_X + 46, Y_CEO + 34, "Valeria · CEO", size=12, weight=600, fill=PAPER)
text(CEO_X + 46, Y_CEO + 50, "sees every layer", size=8, fill=PAPER, family=MONO, opacity=0.72)
# leadership
LEADS = [(380, "Head of Finance", "owns the ledger"), (540, "Head of Delivery", "4 teams · 11 FDEs"), (700, "Head of Platform", "agent commons")]
for lx, ln, ls in LEADS:
    cx = lx + 60
    elbow_up(cx, Y_CEO + 128, CEO_X + 80, Y_CEO + 64, marker=None, stroke=MUTED, sw=1)
for lx, ln, ls in LEADS:
    box(lx, Y_CEO + 128, 120, 48, "input")
    text(lx + 60, Y_CEO + 150, ln, size=10.5, weight=600, anchor="middle")
    text(lx + 60, Y_CEO + 164, ls, size=8, fill=MUTED, family=MONO, anchor="middle")

# Reallocation brief (right)
box(860, Y_CEO + 8, 300, 168, "backend")
eyebrow(876, Y_CEO + 30, "Weekly reallocation brief")
rows = [("DOUBLE DOWN", "Port Scheduling · 50% margin", INK),
        ("FIX", "Asset Health · blocked 9 days", ACCENT),
        ("MOVE", "Luis → Asset Health for 2 weeks", INK),
        ("STOP", "nothing this week", SOFT)]
for i, (k, v, c) in enumerate(rows):
    yy = Y_CEO + 56 + i * 24
    text(876, yy, k, size=8, weight=500, fill=c, family=MONO, ls="0.12em")
    text(960, yy, v, size=10, fill=INK)
text(876, Y_CEO + 164, "drafted by agents · decided by Valeria", size=8, fill=SOFT, family=MONO)

# KPI tiles
KPIS = [("Revenue · Q3", "$3.9M", "+12% vs Q2"), ("Gross margin", "38%", "+4 pts"),
        ("Agent spend", "$38k", "1% of revenue"), ("Hours saved by agents", "2,140", "≈ 13 FTE-weeks"),
        ("Agent ROI", "9.4×", "value ÷ spend"), ("Status requests", "0", "graph stays current")]
tw = (W - 80 - 5 * 12) / 6
for i, (k, v, s) in enumerate(KPIS):
    tx = 40 + i * (tw + 12)
    box(tx, Y_KPI, tw, 80, "backend")
    eyebrow(tx + 12, Y_KPI + 20, k, size=7)
    text(tx + 12, Y_KPI + 52, v, size=26, family=SERIF, fill=INK)
    text(tx + 12, Y_KPI + 68, s, size=8, fill=SOFT, family=MONO)

# ===== 2. Industries + clients (with ledger) =====
band(Y_IND, "Layer 2 · Industries and clients", "where the money comes from")
for cid, c in CLIENTS.items():
    cx = c["cx"]
    # industry -> client connector
    line(cx, Y_IND + 40, cx, Y_CLI, stroke=MUTED, sw=1)
for cid, c in CLIENTS.items():
    cx = c["cx"]
    box(cx - 60, Y_IND, 120, 40, "external")
    text(cx, Y_IND + 18, c["industry"], size=10.5, weight=600, anchor="middle")
    text(cx, Y_IND + 31, "industry", size=7.5, fill=SOFT, family=MONO, anchor="middle")
    box(cx - 72, Y_CLI, 144, 100, "backend")
    text(cx, Y_CLI + 20, c["name"], size=11, weight=600, anchor="middle")
    text(cx - 60, Y_CLI + 40, "revenue", size=7.5, fill=SOFT, family=MONO)
    text(cx + 60, Y_CLI + 40, f"${c['rev']:.1f}M", size=7.5, fill=INK, family=MONO, anchor="end")
    bar(cx - 60, Y_CLI + 44, 120, c["rev"] / 2.0, INK)
    text(cx - 60, Y_CLI + 64, "cost (hours + agents)", size=7.5, fill=SOFT, family=MONO)
    text(cx + 60, Y_CLI + 64, f"${c['cost']:.1f}M", size=7.5, fill=INK, family=MONO, anchor="end")
    bar(cx - 60, Y_CLI + 68, 120, c["cost"] / 2.0, MUTED)
    m = round((c["rev"] - c["cost"]) / c["rev"] * 100)
    text(cx, Y_CLI + 92, f"margin {m}%", size=9, weight=600, fill=INK, anchor="middle", family=MONO)

# rail: value ledger totals
box(RAIL_L, Y_IND, RAIL_R - RAIL_L, 188, "store")
eyebrow(RAIL_L + 12, Y_IND + 20, "Value ledger")
led = [("Revenue", "$3.9M"), ("People cost", "$2.36M"), ("Agent spend", "$0.04M"), ("Margin", "38%"),
       ("Best project ROI", "Port 5.2×"), ("Worst project ROI", "Asset 1.3×")]
for i, (k, v) in enumerate(led):
    yy = Y_IND + 44 + i * 22
    text(RAIL_L + 12, yy, k, size=9.5, fill=MUTED)
    text(RAIL_R - 12, yy, v, size=9.5, weight=600, fill=ACCENT if "Worst" in k else INK, anchor="end", family=MONO)
text(RAIL_L + 12, Y_IND + 178, "effort and outcomes, per project", size=7.5, fill=SOFT, family=MONO)

# ===== 3. Projects =====
band(Y_PRJ, "Layer 3 · Projects and phases", "positions the company holds")
for pid, p in PROJECTS.items():
    c = CLIENTS[p["client"]]
    elbow_up(p["cx"], Y_PRJ, c["cx"], Y_CLI + 100, my=Y_CLI + 116, stroke=MUTED, sw=1)
for pid, p in PROJECTS.items():
    cx = p["cx"]; risk = p["st"] == "risk"
    box(cx - 66, Y_PRJ, 132, 92, "focal" if risk else "backend")
    text(cx, Y_PRJ + 20, p["name"], size=10.5, weight=600, anchor="middle")
    # phases
    for k in range(2):
        px0 = cx - 54 + k * 56
        done = k + 1 < p["phase"]; now = k + 1 == p["phase"]
        fill = INK if done else (ACCENT if (now and risk) else ("rgba(45,49,66,0.45)" if now else "rgba(45,49,66,0.10)"))
        a(f'<rect x="{px0}" y="{Y_PRJ + 32}" width="52" height="8" rx="2" fill="{fill}"/>')
        text(px0 + 26, Y_PRJ + 52, f"phase {k+1}" + (" ✓" if done else (" · now" if now else "")), size=7.5, fill=SOFT, family=MONO, anchor="middle")
    text(cx, Y_PRJ + 70, p["status"], size=8.5, weight=600, fill=ACCENT if risk else INK, anchor="middle", family=MONO)
    text(cx, Y_PRJ + 84, f"ROI {p['roi']}", size=8, fill=SOFT, anchor="middle", family=MONO)

# rail: signals
box(RAIL_L, Y_PRJ, RAIL_R - RAIL_L, 92, "backend")
eyebrow(RAIL_L + 12, Y_PRJ + 20, "Signals to customers")
text(RAIL_L + 12, Y_PRJ + 40, "Bed Flow phase 1 is 6 days ahead.", size=9.5)
text(RAIL_L + 12, Y_PRJ + 54, "Update to Mirabel drafted,", size=9.5)
text(RAIL_L + 12, Y_PRJ + 68, "waiting for Gabriela's approval.", size=9.5)
text(RAIL_L + 12, Y_PRJ + 84, "the truth early, good or bad", size=7.5, fill=SOFT, family=MONO)

# ===== 4. Teams =====
band(Y_TEAM, "Layer 4 · Teams", "and their departments")
for t in TEAMS:
    if t["project"]:
        line(t["cx"], Y_TEAM, t["cx"], Y_PRJ + 92, stroke=MUTED, sw=1)
for t in TEAMS:
    cx = t["cx"]
    internal = t["project"] is None
    box(cx - 66, Y_TEAM, 132, 76, "store" if internal else "backend")
    text(cx, Y_TEAM + 18, t["name"], size=10.5, weight=600, anchor="middle")
    text(cx, Y_TEAM + 31, t["dept"].upper() + " DEPT", size=7, fill=SOFT, family=MONO, anchor="middle", ls="0.12em")
    text(cx, Y_TEAM + 50, f"agents {t['spend']} · {t['saved']} saved", size=7.5, fill=INK, family=MONO, anchor="middle")
    text(cx, Y_TEAM + 66, "internal · serves all teams" if internal else f"{len(t['people'])} people · {sum(len(p[2]) for p in t['people'])} agents",
         size=7.5, fill=SOFT, family=MONO, anchor="middle")

# rail: departments
box(RAIL_L, Y_TEAM, RAIL_R - RAIL_L, 76, "store")
eyebrow(RAIL_L + 12, Y_TEAM + 20, "Departments")
text(RAIL_L + 12, Y_TEAM + 40, "Delivery", size=9.5, fill=MUTED); text(RAIL_R - 12, Y_TEAM + 40, "4 teams · 11", size=9.5, weight=600, anchor="end", family=MONO)
text(RAIL_L + 12, Y_TEAM + 58, "Platform", size=9.5, fill=MUTED); text(RAIL_R - 12, Y_TEAM + 58, "1 team · 2", size=9.5, weight=600, anchor="end", family=MONO)

# ===== 5. Lanes =====
band(B_NEXT, "Layer 5 · Lanes", "people + agents · time flows up")
# time bands
for (y0, y1, lab) in [(B_NEXT, B_NOW, "NEXT"), (B_NOW, B_DONE, "NOW"), (B_DONE, B_END, "DONE")]:
    if lab == "NOW":
        a(f'<rect x="{COL_L - 56}" y="{y0}" width="{COL_R - COL_L + 56}" height="{y1 - y0}" fill="rgba(45,49,66,0.025)"/>')
    line(COL_L - 56, y0, COL_R, y0, stroke=RULE, sw=0.8, dash="2,3")
    eyebrow(COL_L - 52, y0 + 16, lab, fill=SOFT, size=7.5)
line(COL_L - 56, B_END, COL_R, B_END, stroke=RULE, sw=0.8, dash="2,3")

def dot(cx, cy, kind, agent=False, color=INK):
    if agent:
        s = 4
        pts = f"{cx},{cy-s} {cx+s},{cy} {cx},{cy+s} {cx-s},{cy}"
        if kind == "done":
            a(f'<polygon points="{pts}" fill="{color}"/>')
        elif kind == "now":
            a(f'<polygon points="{pts}" fill="{PAPER}" stroke="{color}" stroke-width="1.4"/>')
        return
    if kind == "done":
        a(f'<circle cx="{cx}" cy="{cy}" r="4" fill="{color}"/>')
    elif kind == "now":
        a(f'<circle cx="{cx}" cy="{cy}" r="6" fill="{PAPER}" stroke="{color}" stroke-width="2"/><circle cx="{cx}" cy="{cy}" r="2.2" fill="{color}"/>')
    elif kind == "next":
        a(f'<circle cx="{cx}" cy="{cy}" r="5" fill="{PAPER}" stroke="{color}" stroke-width="1.2" stroke-dasharray="2,2"/>')
    elif kind == "blocked":
        a(f'<circle cx="{cx}" cy="{cy}" r="6" fill="{ACCENT_T}" stroke="{ACCENT}" stroke-width="2"/><circle cx="{cx}" cy="{cy}" r="2.2" fill="{ACCENT}"/>')

person_pos = {}
for t in TEAMS:
    # team group bracket under the team box
    for i, (name, role, agents, consent) in enumerate(t["people"]):
        px = t["px"][i]
        person_pos[name] = px
        op = 1 if consent else 0.35
        # person line: from human icon up to team box bottom
        a(f'<g opacity="{op}">')
        # route: vertical at px from B_END+20 up to B_NEXT-8, then elbow to team center bottom
        top_y = Y_TEAM + 76
        mid = (top_y + B_NEXT) / 2
        if abs(px - t["cx"]) < 1:
            line(px, Y_HUM - 4, px, top_y, stroke=INK, sw=1.4)
        else:
            sx = 6 if t["cx"] > px else -6
            path(f"M {px},{Y_HUM - 4} V {mid + 6} Q {px},{mid} {px + sx},{mid} H {t['cx'] - sx} Q {t['cx']},{mid} {t['cx']},{mid - 6} V {top_y}",
                 stroke=INK, sw=1.4)
        # agent branches (outer agents fork lower, merge higher -> nested, no crossings)
        n = len(agents)
        for j, (an, reused) in enumerate(agents):
            ax = px + AG * (j + 1)
            yf = B_DONE + 72 + 10 * j      # fork (in DONE)
            ym = B_NOW + 26 - 10 * j       # merge (in NOW)
            col = LINK if reused else MUTED
            path(f"M {px},{yf} C {px},{yf - 10} {ax},{yf - 6} {ax},{yf - 18} V {ym + 18} C {ax},{ym + 6} {px},{ym + 10} {px},{ym}",
                 stroke=col, sw=1)
            a(f'<g><title>{escape(an)}{" (reused from the Agent Commons)" if reused else ""}</title>')
            dot(ax, B_DONE + 30 - 6 * j, "done", agent=True, color=col)
            dot(ax, B_NOW + 70 - 6 * j, "now", agent=True, color=col)
            a('</g>')
        # person commits
        dot(px, B_DONE + 92, "done")
        dot(px, B_DONE + 46, "done")
        blocked = name == "Elena"
        dot(px, B_NOW + 54, "blocked" if blocked else "now")
        dot(px, B_NEXT + 60, "next")
        a('</g>')

# dependencies across lanes
ex, lx = person_pos["Elena"], person_pos["Luis"]
yb = B_NOW + 54
path(f"M {ex + 8},{yb} H {lx - 8}", stroke=ACCENT, sw=1.2, dash="5,4", marker="arrow-accent")
a(f'<rect x="{(ex + lx) / 2 - 64}" y="{yb - 20}" width="128" height="12" rx="2" fill="{PAPER}"/>')
text((ex + lx) / 2, yb - 11, "BLOCKED ON · DATA ACCESS", size=7.5, fill=ACCENT, family=MONO, anchor="middle", ls="0.06em")
bx, ax_ = person_pos["Bruno"], person_pos["Ana"]
yd = B_NEXT + 60
path(f"M {bx - 6},{yd} H {ax_ + 7}", stroke=MUTED, sw=1, dash="4,3", marker="arrow")
mx = (ax_ + bx) / 2
a(f'<rect x="{mx - 21}" y="{yd - 22}" width="42" height="12" rx="2" fill="{PAPER}"/>')
text(mx, yd - 13, "WAITS", size=7.5, fill=MUTED, family=MONO, anchor="middle", ls="0.06em")

# rail: agent commons
box(RAIL_L, B_NEXT, RAIL_R - RAIL_L, B_END - B_NEXT, "backend")
eyebrow(RAIL_L + 12, B_NEXT + 20, "Agent Commons")
text(RAIL_L + 12, B_NEXT + 34, "shared agents, ranked by ROI", size=7.5, fill=SOFT, family=MONO)
COMMONS = [("pipeline-builder", "by Marta", "4 users · 3 teams", "14×"),
           ("test-runner", "by Marta", "4 users · 3 teams", "11×"),
           ("update-drafter", "by Gabriela", "2 users · 2 teams", "8×"),
           ("outage-triage", "by Ana", "2 users · 1 team", "6×")]
for i, (an, by, use, roi) in enumerate(COMMONS):
    yy = B_NEXT + 56 + i * 64
    line(RAIL_L + 12, yy - 10, RAIL_R - 12, yy - 10, stroke=RULE, sw=0.8)
    text(RAIL_L + 12, yy + 6, an, size=10, weight=600, fill=LINK, family=MONO)
    text(RAIL_R - 12, yy + 6, roi, size=14, family=SERIF, anchor="end")
    text(RAIL_L + 12, yy + 22, use, size=8, fill=MUTED, family=MONO)
    text(RAIL_L + 12, yy + 36, f"credit → {by.split(' ')[1]}", size=8, fill=SOFT, family=MONO)
text(RAIL_L + 12, B_END - 12, "reuse sends credit to the creator", size=7.5, fill=SOFT, family=MONO)

# ===== 6. Humans =====
for t in TEAMS:
    for i, (name, role, agents, consent) in enumerate(t["people"]):
        px = t["px"][i]
        person_icon(px, Y_HUM, fill=INK if consent else SOFT, opacity=1 if consent else 0.45)
        text(px, Y_HUM + 38, name, size=9, weight=600, anchor="middle", fill=INK if consent else SOFT)
        text(px, Y_HUM + 50, f"{len(agents)} ag" if consent else "team only", size=7, fill=SOFT, family=MONO, anchor="middle")
    # team bracket
    a(f'<path d="M {t["x0"] + 4},{Y_HUM + 60} V {Y_HUM + 66} H {t["x1"] - 4} V {Y_HUM + 60}" fill="none" stroke="{RULE2}" stroke-width="1"/>')
    text(t["cx"], Y_HUM + 80, t["name"].upper(), size=7, fill=SOFT, family=MONO, anchor="middle", ls="0.14em")

# rail: people summary
box(RAIL_L, Y_HUM - 8, RAIL_R - RAIL_L, 96, "store")
eyebrow(RAIL_L + 12, Y_HUM + 12, "People and agents")
text(RAIL_L + 12, Y_HUM + 34, "13 people", size=9.5, fill=MUTED); text(RAIL_R - 12, Y_HUM + 34, "22 agents", size=9.5, weight=600, anchor="end", family=MONO)
text(RAIL_L + 12, Y_HUM + 52, "agents reused", size=9.5, fill=MUTED); text(RAIL_R - 12, Y_HUM + 52, "9 of 22", size=9.5, weight=600, anchor="end", family=MONO)
text(RAIL_L + 12, Y_HUM + 70, "lanes shared", size=9.5, fill=MUTED); text(RAIL_R - 12, Y_HUM + 70, "11 of 13", size=9.5, weight=600, anchor="end", family=MONO)

# ===== Footer: constitution + legend =====
line(40, Y_FOOT, W - 40, Y_FOOT, stroke=RULE2, sw=1)
eyebrow(40, Y_FOOT + 20, "The constitution, built into this view")
rules = ["Measure value, not activity: no keystrokes, commits or messages as performance.",
         "Teams by default, individuals by consent: Diego and Hugo show as team-only.",
         "Agents suggest and draft. Valeria and the leads decide. No automated decisions about people."]
for i, r in enumerate(rules):
    text(40, Y_FOOT + 44 + i * 20, r, size=13, family=SERIF, italic=True)

YL = Y_FOOT + 120
line(40, YL, W - 40, YL, stroke=RULE, sw=0.8)
eyebrow(40, YL + 16, "Legend")
lx0 = 40; ly = YL + 36
def leg(x, label):
    text(x, ly + 3, label, size=8.5, fill=MUTED)
# person line
line(lx0, ly, lx0 + 24, ly, stroke=INK, sw=1.4); leg(lx0 + 30, "Person lane")
path(f"M {lx0 + 120},{ly} H {lx0 + 144}", stroke=MUTED, sw=1); leg(lx0 + 150, "Agent branch")
path(f"M {lx0 + 240},{ly} H {lx0 + 264}", stroke=LINK, sw=1); leg(lx0 + 270, "Agent reused from the Commons")
a(f'<circle cx="{lx0 + 440}" cy="{ly}" r="4" fill="{INK}"/>'); leg(lx0 + 450, "Done")
a(f'<circle cx="{lx0 + 500}" cy="{ly}" r="6" fill="{PAPER}" stroke="{INK}" stroke-width="2"/><circle cx="{lx0 + 500}" cy="{ly}" r="2.2" fill="{INK}"/>'); leg(lx0 + 512, "Now")
a(f'<circle cx="{lx0 + 560}" cy="{ly}" r="5" fill="{PAPER}" stroke="{INK}" stroke-width="1.2" stroke-dasharray="2,2"/>'); leg(lx0 + 572, "Next")
a(f'<circle cx="{lx0 + 620}" cy="{ly}" r="6" fill="{ACCENT_T}" stroke="{ACCENT}" stroke-width="2"/>'); leg(lx0 + 632, "Blocked / at risk")
a(f'<polygon points="{lx0 + 730},{ly - 4} {lx0 + 734},{ly} {lx0 + 730},{ly + 4} {lx0 + 726},{ly}" fill="{MUTED}"/>'); leg(lx0 + 740, "Agent run")
person_icon(lx0 + 820, ly - 12, fill=SOFT, opacity=0.45); leg(lx0 + 834, "Lane not shared (team-only)")
text(40, YL + 72, "All names, clients and numbers are fictional and illustrative. Hover an agent diamond to see its name.", size=8, fill=SOFT, family=MONO)

body = "\n      ".join(svg)
html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Company Graph CEO view · Vertical map</title>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{ font-family: {SANS}; background: {PAPER}; color: {INK}; padding: 3rem 2rem; }}
    .frame {{ max-width: 1200px; margin: 0 auto; }}
    .eyebrow {{ font-family: {MONO}; font-size: 0.66rem; font-weight: 500; letter-spacing: 0.18em; text-transform: uppercase; color: {MUTED}; margin-bottom: 0.5rem; }}
    h1 {{ font-family: {SERIF}; font-size: clamp(1.5rem, 2.4vw + 0.75rem, 2.2rem); font-weight: 400; letter-spacing: -0.02em; line-height: 1.15; margin-bottom: 0.5rem; }}
    .lede {{ font-family: {SERIF}; font-style: italic; font-size: 1.1rem; color: {MUTED}; margin-bottom: 1.5rem; max-width: 60ch; }}
    .scroll {{ overflow-x: auto; }}
    svg {{ width: 100%; min-width: {W}px; display: block; }}
  </style>
</head>
<body>
  <div class="frame">
    <p class="eyebrow">Company Graph · product vision · fictional demo company</p>
    <h1>What the CEO sees: one company, top to bottom</h1>
    <p class="lede">Money at the top, people at the bottom, and every line in between connected. Read it downward to find who creates the value; read it upward to see where each person's work lands.</p>
    <div class="scroll">
    <svg viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="company-graph-ceo-view-title company-graph-ceo-view-desc">
      <title id="company-graph-ceo-view-title">Company Graph: the CEO view</title>
      <desc id="company-graph-ceo-view-desc">A vertical map of a fictional company: the CEO cockpit with financials and a reallocation brief, then industries and clients with revenue and cost, projects with phases and ROI, teams and departments, and at the bottom each person's lane with parallel agent branches, dependencies and shared agents.</desc>
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="{MUTED}"/></marker>
        <marker id="arrow-accent" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="{ACCENT}"/></marker>
      </defs>
      {body}
    </svg>
    </div>
  </div>
</body>
</html>
"""
open(OUT, "w").write(html)
print("wrote", OUT, "teams:", [(t["name"], round(t["x0"]), round(t["x1"])) for t in TEAMS])
