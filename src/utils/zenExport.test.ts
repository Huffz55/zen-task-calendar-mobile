import { describe, it, expect } from 'vitest';
import type { Task } from '../types';
import { generateICSContent, generateMarkdownContent } from './zenExport';

const sampleTasks: Task[] = [
  {
    id: 'm1',
    title: 'Plan, sprint; review\\notes',
    date: '2026-11-15',
    recurrence: 'none',
    tag: 'work',
    completedDates: ['2026-11-15'],
    estimatedMinutes: 45,
  },
  {
    id: 'm2',
    title: 'Archived item',
    date: '2026-11-14',
    recurrence: 'none',
    completedDates: [],
    isArchived: true,
  },
  {
    id: 'm3',
    title: 'Triage thought',
    date: '2026-11-10',
    recurrence: 'none',
    completedDates: [],
    isInbox: true,
    tag: 'ideas',
  },
];

describe('mobile zenExport', () => {
  it('generates valid iCalendar events excluding archived tasks', () => {
    const ics = generateICSContent(sampleTasks);

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('PRODID:-//Kanso Mobile//EN');
    expect(ics).toContain('UID:m1@kanso.app');
    expect(ics).toContain('SUMMARY:Plan  sprint  review notes');
    expect(ics).toContain('STATUS:COMPLETED');
    expect(ics).toContain('DESCRIPTION:Tag: work | Est: 45m');
    expect(ics).not.toContain('Archived item');
  });

  it('generates Markdown grouped by date and unscheduled section', () => {
    const md = generateMarkdownContent(sampleTasks);

    expect(md).toMatch(/^\*Exported from Kanso on \d{4}-\d{2}-\d{2}\*$/m);
    expect(md).not.toContain('Obsidian');
    expect(md).toContain('## 2026-11-15');
    expect(md).toContain('- [x] Plan, sprint; review\\notes #work (45m)');
    expect(md).toContain('## Unscheduled');
    expect(md).toContain('- [ ] Triage thought #ideas');
    expect(md).not.toContain('Archived item');
  });
});
