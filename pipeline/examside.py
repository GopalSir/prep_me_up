#!/usr/bin/env python3
"""
Read past-year GATE questions from questions.examside.com (dev tool, not used by the site).

    python3 pipeline/examside.py topic <topic-url>     # list the topic's questions (JSON)
    python3 pipeline/examside.py question <question-url>  # one question as JSON

A question comes back as { url, paper, year, paper_set, marks, type, stem, options, explanation }.
examside renders maths as SVG glyphs; `math_text` rebuilds a plain-text form from glyph
positions (x^(2), (a)/(b), subscripts). Always compare a maths-heavy stem with the page.

The answer key is not in the page markup; it is taken from the explanation text and solved
independently (see CLAUDE.md, zero-hallucination rule). Responses are cached in
pipeline/.cache/ (ignored by git) so pages are fetched once.
"""
import hashlib
import html
import json
import re
import sys
import time
import unicodedata
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

BASE = "https://questions.examside.com"
CACHE = Path(__file__).resolve().parent / ".cache"
UA = "Mozilla/5.0 (compatible; prep-me-up question index)"


def fetch(url: str) -> str:
    CACHE.mkdir(exist_ok=True)
    f = CACHE / (hashlib.sha1(url.encode()).hexdigest() + ".html")
    if f.exists():
        return f.read_text(encoding="utf-8")
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                text = r.read().decode("utf-8", "replace")
            f.write_text(text, encoding="utf-8")
            time.sleep(0.6)  # be gentle with the site
            return text
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2 * (attempt + 1))


# ---------------------------------------------------------------- maths
SPECIAL = {"−": "-", "∗": "*", "⋅": "·", "∣": "|", " ": " ", " ": " "}
TF = re.compile(r"(translate|scale|matrix)\(([^)]*)\)")


def glyph(href: str) -> str:
    m = re.match(r"#MJX-[A-Z]+-[A-Z-]*?-?([0-9A-F]{2,6})$", href or "")
    if not m:
        return ""
    ch = chr(int(m.group(1), 16))
    ch = SPECIAL.get(ch, ch)
    return unicodedata.normalize("NFKC", ch)


def compose(t, a):
    # affine (a,b,c,d,e,f) applied after t
    A = [[t[0], t[2], t[4]], [t[1], t[3], t[5]]]
    x = [[a[0], a[2], a[4]], [a[1], a[3], a[5]], [0, 0, 1]]
    r = [[sum(A[i][k] * x[k][j] for k in range(3)) for j in range(3)] for i in range(2)]
    return (r[0][0], r[1][0], r[0][1], r[1][1], r[0][2], r[1][2])


def parse_tf(s):
    m = (1, 0, 0, 1, 0, 0)
    for kind, args in TF.findall(s or ""):
        v = [float(x) for x in re.split(r"[ ,]+", args.strip()) if x]
        if kind == "translate":
            a = (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0)
        elif kind == "scale":
            a = (v[0], 0, 0, v[1] if len(v) > 1 else v[0], 0, 0)
        else:
            a = tuple(v)
        m = compose(m, a)
    return m


def collect(el, m, out):
    m = compose(m, parse_tf(el.get("transform")))
    tag = el.tag.split("}")[-1]
    if tag == "use":
        ch = glyph(el.get("href") or el.get("{http://www.w3.org/1999/xlink}href"))
        if ch:
            out.append({"k": "g", "x": m[4], "y": m[5], "s": abs(m[3]), "c": ch})
    elif tag == "text":
        t = "".join(el.itertext())
        if t.strip():
            out.append({"k": "g", "x": m[4], "y": m[5], "s": abs(m[3]), "c": " " + t.strip() + " "})
    elif tag == "rect":
        w, h = float(el.get("width", 0)), float(el.get("height", 0))
        x, y = float(el.get("x", 0)), float(el.get("y", 0))
        out.append({"k": "r", "x": m[4] + x * m[0], "y": m[5] + (y + h / 2) * m[3], "w": w * abs(m[0]), "s": abs(m[3])})
    for c in el:
        collect(c, m, out)


def linear(items):
    """Turn positioned glyphs into text: fractions, then super/subscripts, left to right."""
    if not items:
        return ""
    rects = sorted([i for i in items if i["k"] == "r" and i["w"] > 200], key=lambda r: -r["w"])
    glyphs = [i for i in items if i["k"] == "g"]
    for r in rects:
        inside = [g for g in glyphs if r["x"] - 50 <= g["x"] <= r["x"] + r["w"] + 50]
        num = [g for g in inside if g["y"] > r["y"]]
        den = [g for g in inside if g["y"] < r["y"]]
        if num and den:
            token = {"k": "g", "x": r["x"], "y": r["y"] - 250 * r["s"], "s": max(g["s"] for g in inside),
                     "c": f"({linear(num)})/({linear(den)})"}
            glyphs = [g for g in glyphs if g not in inside] + [token]
    if not glyphs:
        return ""
    glyphs.sort(key=lambda g: g["x"])
    big = max(g["s"] for g in glyphs)
    base = [g for g in glyphs if g["s"] >= big * 0.95]
    ys = sorted(g["y"] for g in base)
    by = ys[len(ys) // 2]
    out, mode, buf = [], None, []

    def flush():
        nonlocal buf, mode
        if buf:
            out.append(("^(" if mode == "sup" else "_(") + "".join(buf) + ")")
        buf, mode = [], None

    for g in glyphs:
        kind = None
        if g["s"] < big * 0.95:
            # the SVG root flips y (scale(1,-1)), so a raised glyph has a smaller y
            if g["y"] < by - 150 * big:
                kind = "sup"
            elif g["y"] > by + 100 * big:
                kind = "sub"
        if kind:
            if mode and mode != kind:
                flush()
            mode = kind
            buf.append(g["c"])
        else:
            flush()
            out.append(g["c"])
    flush()
    return re.sub(r"\s+", " ", "".join(out)).strip()


def math_text(svg: str) -> str:
    svg = re.sub(r"\sxmlns(:\w+)?=\"[^\"]*\"", "", svg)
    try:
        root = ET.fromstring(svg)
    except ET.ParseError:
        return "[math]"
    tables = [g for g in root.iter() if g.get("data-mml-node") == "mtable"]
    items = []
    collect(root, (1, 0, 0, 1, 0, 0), items)
    if tables:
        # rows of a table: group by y (SVG y grows downward after the root's scale(1,-1))
        rows = {}
        for i in items:
            rows.setdefault(round(i["y"] / 400), []).append(i)
        return " ; ".join(linear(v) for k, v in sorted(rows.items()))
    return linear(items)


def to_text(fragment: str) -> str:
    fragment = re.sub(r"<mjx-container[^>]*>(.*?)</mjx-container>",
                      lambda m: " " + math_text(m.group(1)) + " ", fragment, flags=re.S)
    fragment = re.sub(r"<pre[^>]*>(.*?)</pre>", lambda m: "\n```\n" + html.unescape(re.sub(r"<[^>]+>", "", m.group(1))) + "\n```\n", fragment, flags=re.S)
    fragment = re.sub(r"<br\s*/?>|</p>|</li>|</tr>", "\n", fragment)
    fragment = re.sub(r"</td>|</th>", " | ", fragment)
    fragment = re.sub(r"<img[^>]*>", " [IMAGE] ", fragment)
    text = html.unescape(re.sub(r"<[^>]+>", "", fragment))
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.split("\n")]
    return "\n".join(ln for ln in lines if ln).strip()


# ---------------------------------------------------------------- pages
def clean_stem(t: str) -> str:
    # numerical-answer pages have no options block, so the fallback slice carries the card
    # header ("... Numerical +1 −0") and the answer box; keep only the question text
    t = re.sub(r"^.*?data-answered=\"\w+\">\s*", "", t, flags=re.S)
    t = re.sub(r"^\d+\s+GATE (?:CSE|IT) \d{4}(?: Set \d)?\s+\S+\s+\+\d\s+[−-]\d(?:\.\d+)?\s*", "", t)
    return re.split(r"\s*Your answer\b", t)[0].strip()


def topic(url: str) -> list[dict]:
    s = fetch(url)
    out = []
    for sec in re.finditer(r'<section class="cp-group[^"]*" id="marks-(\d)">(.*?)</section>', s, re.S):
        marks = int(sec.group(1))
        for href, body in re.findall(r'<a class="preview-row" href="([^"]+)">(.*?)</a>', sec.group(2), re.S):
            papers = re.findall(r"GATE (?:CSE|IT) \d{4}(?: Set \d)?", body)
            out.append({"url": BASE + href, "marks": marks, "paper": papers[-1] if papers else "",
                        "math": body.count("<mjx-container"), "image": "<img" in body,
                        "preview": to_text(body)[:300]})
    return out


def question(url: str) -> dict:
    s = fetch(url)
    i = s.find('class="question-component')
    j = s.find('class="question-component', i + 10)  # related questions follow; keep only this one
    comp = s[i:j if j > 0 else len(s)]
    paper = re.search(r'class="q-paper">([^<]+)<', comp).group(1).strip()
    chip = re.search(r'q-chip-type">([^<]+)<', comp).group(1)
    marks = re.search(r"marks-badge[^>]*>\+?(\d)", comp)
    qtype = "MSQ" if "Multiple Correct" in chip else "NAT" if "Numerical" in chip else "MCQ"
    nat_key = re.search(r"Correct answer is\s*([^<\s]+)", comp)
    stem_m = re.search(r'<div class="q-body[^"]*"[^>]*>(.*?)<div class="options"', comp, re.S) \
        or re.search(r'class="question-text[^"]*"[^>]*>(.*?)(?:<div class="options"|<div class="nat)', comp, re.S)
    stem_html = stem_m.group(1) if stem_m else comp[:comp.find('<div class="options"')]
    options = [to_text(o) for o in re.findall(
        r'<div class="option-content question">(.*?)</div> <span class="option-tag"', comp, re.S)]
    exp_i = comp.find("Explanation")
    explanation = to_text(comp[exp_i + len("Explanation"):comp.find("</section>", exp_i) if "</section>" in comp[exp_i:] else exp_i + 20000]) if exp_i >= 0 else ""
    m = re.match(r"GATE (CSE|IT) (\d{4})(?: Set (\d))?", paper)
    return {"url": url, "paper": paper, "source_exam": f"GATE {m.group(1)}" if m else paper,
            "year": int(m.group(2)) if m else None, "paper_set": f"Set {m.group(3)}" if m and m.group(3) else "",
            "marks": int(marks.group(1)) if marks else None, "type": qtype,
            "stem": clean_stem(to_text(stem_html)), "options": options,
            "nat_key": nat_key.group(1) if nat_key else None, "explanation": explanation[:3000],
            "has_image": "<img" in stem_html}


if __name__ == "__main__":
    cmd, url = sys.argv[1], sys.argv[2]
    print(json.dumps(topic(url) if cmd == "topic" else question(url), indent=1, ensure_ascii=False))
