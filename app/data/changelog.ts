export type ChangeType = 'new' | 'improved' | 'fixed'

export interface ChangelogEntry {
  id: string
  date: string
  title: string
  titleKey?: string
  url: string
  type: ChangeType
}

export const changelogEntries: readonly ChangelogEntry[] = [
  {
    id: 'smart-print-launch',
    date: '2026-11-19',
    title: 'Print Multiple Images on One Page',
    titleKey: 'tools.smart-print.name',
    url: '/print-multiple-images-on-one-page',
    type: 'new',
  },
  {
    id: 'save-your-paper-launch',
    date: '2026-11-19',
    title: 'Save Paper When Printing Images',
    titleKey: 'tools.save-your-paper.name',
    url: '/save-your-paper',
    type: 'new',
  },
  {
    id: 'chinese-homework-printer-launch',
    date: '2026-11-19',
    title: 'Print Chinese Homework Photos',
    titleKey: 'tools.chinese-homework-printer.name',
    url: '/chinese-homework-printer',
    type: 'new',
  },
]
