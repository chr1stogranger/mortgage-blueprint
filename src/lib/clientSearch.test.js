import { describe, it, expect } from 'vitest';
import { searchClients, matchesClient, mergeBook, indexPipeline } from './clientSearch.js';

const book = [
  { id: 'a', name: 'Anna Williamson', email: 'anna@demo.example', status: 'active' },
  { id: 'f', name: 'Foster, William', email: 'wf@demo.example', phone: '(510) 555-0142', status: 'lead' },
  { id: 'j', name: 'José Núñez', email: '', coborrower_email: 'mia@demo.example', status: 'closed' },
];
const ids = (q) => searchClients(book, q).map((c) => c.id);

describe('client search', () => {
  it('finds a name typed in either order, whatever the saved status', () => {
    for (const q of ['William Foster', 'foster william', 'Foster, Will', 'fost']) expect(ids(q)).toEqual(['f']);
  });
  it('puts names that start with the words first', () => {
    expect(ids('will')).toEqual(['a', 'f']);
    expect(ids('william f')).toEqual(['f']);
    expect(ids('demo.example')).toEqual(['a', 'f', 'j']);
    expect(searchClients([{ id: 1, name: 'Ann Goodwill' }, { id: 2, name: 'Will Hay' }], 'will').map((c) => c.id)).toEqual([2, 1]);
  });
  it('reads phones by digits, accents and the co-borrower email', () => {
    expect(ids('510-555-0142')).toEqual(['f']);
    expect(ids('+1 510 555 0142')).toEqual(['f']);
    expect(ids('jose nunez')).toEqual(['j']);
    expect(ids('mia@')).toEqual(['j']);
  });
  it('needs every word', () => {
    expect(ids('william nunez')).toEqual([]);
    expect(matchesClient('  ', book[0])).toBe(false);
  });
});

describe('the whole book', () => {
  it('keeps the loaded copy and adds everyone else once', () => {
    expect(mergeBook([{ id: 'f', name: 'New name' }], book).map((c) => c.name)).toEqual(['New name', 'Anna Williamson', 'José Núñez']);
  });
  it('badges by the Arive stage and lists files with no Blueprint', () => {
    const p = {
      loans: [{ borrower: 'Pat Stone', class: 'live' }, { borrower: 'Pat Stone', class: 'live' }],
      leads: [{ borrower: 'William Foster', class: 'lead', status: 'PREAPPROVED' }, { borrower: 'A W', bpClientId: 'a', class: 'lead', status: 'QUALIFICATION' }],
    };
    const x = indexPipeline(p, book);
    expect(book.map(x.stageOf)).toEqual(['lead', 'pre_approved', '']);
    expect(x.unfiled.map((r) => r.borrower)).toEqual(['Pat Stone']);
    expect(indexPipeline(null, book).unfiled).toEqual([]);
  });
});
