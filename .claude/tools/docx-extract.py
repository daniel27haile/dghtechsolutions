#!/usr/bin/env python3
"""
Extract a Word (.docx) file for course authoring: text in document order, with a marker
where each embedded image sits, and the images saved so they can be read.

    python3 -I .claude/tools/docx-extract.py source.docx --out course-drafts/<name>/sources/<doc>

Why not just `textutil -convert txt`? It keeps the text but silently drops images (verified
Dec 2026: an embedded diagram became an empty line). This script reads the .docx package
directly (standard library only: zipfile + xml), so nothing is installed.

Output (stdout), one block per paragraph or table row:
    [p12] Q3. What does the diagram show?
    [p13] [IMAGE 1: word/media/image1.png -> <out>/image1.png]
    [p14] [list item, level 0] Answer: B          (Word auto-numbering is not stored as text)
    [t1 r2] cell 1 | cell 2

Limits: Word's automatic list numbers (1., a), i.) are not text in the file, so they are
marked, not reproduced; equations (OMML), text boxes and charts are listed as markers;
linked (not embedded) images cannot be extracted.
"""
import sys, os, zipfile, posixpath, argparse
import xml.etree.ElementTree as ET

NS = {
    'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'v': 'urn:schemas-microsoft-com:vml',
    'm': 'http://schemas.openxmlformats.org/officeDocument/2006/math',
    'rel': 'http://schemas.openxmlformats.org/package/2006/relationships',
}
W = '{%s}' % NS['w']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('docx')
    ap.add_argument('--out', required=True, help='folder for extracted images')
    args = ap.parse_args()

    try:
        z = zipfile.ZipFile(args.docx)
    except (zipfile.BadZipFile, FileNotFoundError) as e:
        sys.exit(f'docx-extract: cannot open {args.docx}: {e}')
    names = set(z.namelist())
    if 'word/document.xml' not in names:
        sys.exit('docx-extract: not a Word document (word/document.xml missing). Old .doc files must be saved as .docx first.')

    rels = {}
    if 'word/_rels/document.xml.rels' in names:
        for rel in ET.fromstring(z.read('word/_rels/document.xml.rels')).findall('rel:Relationship', NS):
            rels[rel.get('Id')] = (rel.get('Target'), rel.get('TargetMode'))

    os.makedirs(args.out, exist_ok=True)
    body = ET.fromstring(z.read('word/document.xml')).find('w:body', NS)
    counters = {'p': 0, 't': 0, 'img': 0}
    saved = []

    def image_marker(rid):
        target, mode = rels.get(rid, (None, None))
        counters['img'] += 1
        n = counters['img']
        if not target:
            return f'[IMAGE {n}: relationship {rid} not found]'
        if mode == 'External':
            return f'[IMAGE {n}: linked, not embedded ({target}); cannot be extracted]'
        part = posixpath.normpath(posixpath.join('word', target))
        if part not in names:
            return f'[IMAGE {n}: {part} missing from the file]'
        dest = os.path.join(args.out, f'image{n}{os.path.splitext(part)[1]}')
        with open(dest, 'wb') as f:
            f.write(z.read(part))
        saved.append(dest)
        return f'[IMAGE {n}: {part} -> {dest}]'

    def paragraph_text(p):
        parts = []
        for el in p.iter():
            tag = el.tag
            if tag == W + 't':
                parts.append(el.text or '')
            elif tag in (W + 'tab',):
                parts.append('\t')
            elif tag in (W + 'br', W + 'cr'):
                parts.append('\n')
            elif tag == '{%s}blip' % NS['a']:
                rid = el.get('{%s}embed' % NS['r']) or el.get('{%s}link' % NS['r'])
                parts.append(' ' + image_marker(rid) + ' ')
            elif tag == '{%s}imagedata' % NS['v']:
                parts.append(' ' + image_marker(el.get('{%s}id' % NS['r'])) + ' ')
            elif tag == '{%s}oMath' % NS['m']:
                parts.append(' [EQUATION: not extracted; check the original] ')
            elif tag == W + 'txbxContent':
                parts.append(' [TEXT BOX: contents follow] ')
        text = ''.join(parts).strip()
        prefix = ''
        num = p.find('w:pPr/w:numPr', NS)
        if num is not None:
            lvl = num.find('w:ilvl', NS)
            prefix = f'[list item, level {lvl.get(W + "val") if lvl is not None else 0}] '
        return prefix + text

    for block in body:
        if block.tag == W + 'p':
            counters['p'] += 1
            text = paragraph_text(block)
            if text:
                print(f"[p{counters['p']}] {text}")
        elif block.tag == W + 'tbl':
            counters['t'] += 1
            for r, row in enumerate(block.findall('w:tr', NS), 1):
                cells = [' '.join(filter(None, (paragraph_text(p) for p in cell.findall('.//w:p', NS)))) for cell in row.findall('w:tc', NS)]
                print(f"[t{counters['t']} r{r}] " + ' | '.join(cells))

    print(f"\n# {counters['img']} image(s) found, {len(saved)} extracted to {args.out}")


if __name__ == '__main__':
    main()
