#!/usr/bin/env python3
"""Render the EN board report HTML -> PDF (A4) and page previews. Checks overflow."""
import os
import sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(HERE, "amazon-de-2027-trend-report.html")
PDF = os.path.join(HERE, "Amazon_DE_2027_Trend_Radar_Board_Report_EN.pdf")
PREV = os.path.join(HERE, "_preview")
os.makedirs(PREV, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 794, "height": 1123}, device_scale_factor=2)
    pg.goto("file://" + HTML, wait_until="load")
    pg.evaluate("document.fonts.ready")
    pg.wait_for_timeout(400)
    info = pg.evaluate("""() => [...document.querySelectorAll('.page')].map((el,i)=>({
        i:i+1, sh: el.scrollHeight, ch: el.clientHeight,
        over: el.scrollHeight > el.clientHeight + 1
    }))""")
    bad = [x for x in info if x["over"]]
    print("pages:", len(info), "overflow:", bad if bad else "none")
    pg.pdf(path=PDF, format="A4", print_background=True, prefer_css_page_size=True,
           margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
    for i, el in enumerate(pg.locator(".page").all()):
        el.screenshot(path=os.path.join(PREV, f"p{i+1:02d}.png"))
    b.close()
print("PDF ->", PDF, os.path.getsize(PDF), "bytes")
