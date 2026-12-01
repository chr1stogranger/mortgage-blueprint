import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import SidebarSwitcher from './SidebarSwitcher.jsx';

const T = { text: '#111', textTertiary: '#888', separator: '#ddd', blue: '#3B6BF5' };
const html = (props) => renderToStaticMarkup(<SidebarSwitcher T={T} borrowerProps={{ borrowers: [] }} {...props} />);

describe('SidebarSwitcher: Flyers section', () => {
  const flyers = [
    { id: 'f1', token: 'a1B2c3D4e5F6', label: '12 Oak St, Mill Valley', template: 'openhouse', leads: 2 },
    { id: 'f2', token: 'g7H8i9J0k1L2', label: '12 Oak St, Mill Valley', template: 'buydown', leads: 0 },
  ];

  it('lists each flyer by street with its kind and lead count', () => {
    const out = html({ flyers });
    expect(out).toContain('Flyers');
    expect(out.match(/12 Oak St</g)).toHaveLength(2);
    expect(out).toContain('Financing');
    expect(out).toContain('Buydown');
    expect(out).toContain('2 people have signed in from it.');
    expect(out).not.toContain('0 people');
  });

  it('is absent when the book has no flyers with a property link', () => {
    expect(html({ flyers: [] })).not.toContain('Flyers');
    expect(html({})).not.toContain('Flyers');
  });

  it('stays apart from Recent', () => {
    const out = html({ flyers, recents: [{ borrowerId: 'b1', borrowerName: 'Sam Rivera', status: 'active' }] });
    expect(out.indexOf('Recent')).toBeLessThan(out.indexOf('Flyers'));
    expect(out.indexOf('Sam Rivera')).toBeLessThan(out.indexOf('Flyers'));
  });
});
