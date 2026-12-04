"""Merges the submission's parts into one PDF, called by make-submission.mjs with a JSON plan:
{"out": path, "parts": [{"file", "title"}], "toc": [[text on page 1, page it points to]]}.
Each part gets a bookmark; each contents text on page 1 becomes a link to its page. Needs PyMuPDF (fitz).
"""
import json
import sys

import fitz

plan = json.loads(sys.argv[1])
out = fitz.open()
marks = []
for part in plan["parts"]:
    src = fitz.open(part["file"])
    marks.append([1, part["title"], out.page_count + 1])
    out.insert_pdf(src)
    src.close()
out.set_toc(marks)
first = out[0]
for text, page in plan["toc"]:
    hits = first.search_for(text)
    if not hits:
        sys.exit(f"contents text not found on page 1: {text}")
    for rect in hits:
        first.insert_link({"kind": fitz.LINK_GOTO, "from": rect, "page": page - 1, "to": fitz.Point(0, 0)})
out.set_metadata({"title": "Postcards from Orbit · Group 2 · Submission", "author": "Gabriela, Roger, Raphaël P., Raphaël A.", "subject": "ESADE · AI Applications and Insights for Entrepreneurs · Prof. Jiho Yang", "creator": "presentation/submission/make-submission.mjs"})
out.save(plan["out"], garbage=3, deflate=True)
links = sum(1 for p in out for l in p.get_links() if l["kind"] == fitz.LINK_URI)
print(f"{out.page_count} pages, {len(marks)} bookmarks, {links} web links, {len(plan['toc'])} contents links")
