import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import SidebarSwitcher from './SidebarSwitcher.jsx';

const T = { text: '#111', textTertiary: '#888', separator: '#ddd', blue: '#3B6BF5' };
const html = (props) => renderToStaticMarkup(<SidebarSwitcher T={T} borrowerProps={{ borrowers: [] }} {...props} />);

describe('SidebarSwitcher: clients only', () => {
  const recents = [{ borrowerId: 'b1', borrowerName: 'Sam Rivera', status: 'active' }];

  it('has no Flyers section (they live on My Pipeline)', () => {
    const out = html({
      recents,
      flyers: [{ id: 'f1', token: 'a1B2c3D4e5F6', label: '12 Oak St, Mill Valley', template: 'openhouse', leads: 2 }],
    });
    expect(out).toContain('Recent');
    expect(out).not.toContain('Flyers');
    expect(out).not.toContain('12 Oak St');
  });

  it('keeps the search bar a search bar while a client is open', () => {
    const open = { id: 'b1', name: 'Sam Rivera', email: 'sam.rivera@demo.example' };
    const out = html({ recents, activeBorrowerId: 'b1', borrowerProps: { borrowers: [open], activeBorrower: open } });
    expect(out).toContain('Find or add client...');
    // The open client is named once, on its highlighted Recent row.
    expect(out).not.toContain('sam.rivera@demo.example');
    expect(out.match(/Sam Rivera/g)).toHaveLength(1);
  });

  it('reads the same with no client open', () => {
    expect(html({ recents })).toContain('Find or add client...');
  });
});
