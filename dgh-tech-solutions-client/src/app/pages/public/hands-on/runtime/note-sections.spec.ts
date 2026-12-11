import { groupSections, splitNoteSections } from './note-sections';

describe('hands-on: note sections', () => {
  it('splits each note at its "## " headings, keeping "### " inside the section', () => {
    const s = splitNoteSections([
      { title: 'Basics', content: '## Overview\nWelcome.\n\n### Sub\nMore.\n\n## Functions\nCode here.' },
      { title: 'Arrays', content: '## Arrays\nLists.' },
    ]);
    expect(s.map(x => [x.note, x.title, x.body])).toEqual([
      [0, 'Overview', 'Welcome.\n\n### Sub\nMore.'],
      [0, 'Functions', 'Code here.'],
      [1, 'Arrays', 'Lists.'],
    ]);
    expect(s[2].noteTitle).toBe('Arrays');
  });

  it('ignores "## " lines inside code fences', () => {
    const s = splitNoteSections([{ title: 'N', content: '## Code\n```py\n## not a heading\nx = 1\n```\nAfter.' }]);
    expect(s.length).toBe(1);
    expect(s[0].body).toContain('## not a heading');
    expect(s[0].body).toContain('After.');
  });

  it('keeps text before the first heading as a section named after the note, and skips it when blank', () => {
    expect(splitNoteSections([{ title: 'Intro', content: 'Hello.\n\n## Next\nBody.' }]).map(x => x.title)).toEqual(['Intro', 'Next']);
    expect(splitNoteSections([{ title: 'Intro', content: '\n\n## Next\nBody.' }]).map(x => x.title)).toEqual(['Next']);
  });

  it('turns a note without headings into one section', () => {
    expect(splitNoteSections([{ title: 'Plain', content: 'Just text.' }])).toEqual([{ note: 0, noteTitle: 'Plain', title: 'Plain', body: 'Just text.' }]);
  });

  it('groups sections by note for the contents list', () => {
    const s = splitNoteSections([
      { title: 'A', content: '## One\nx\n## Two\ny' },
      { title: 'B', content: '## Three\nz' },
    ]);
    expect(groupSections(s)).toEqual([
      { note: 0, title: 'A', items: [{ index: 0, title: 'One' }, { index: 1, title: 'Two' }] },
      { note: 1, title: 'B', items: [{ index: 2, title: 'Three' }] },
    ]);
  });
});
