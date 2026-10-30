export default defineAppConfig({
  ui: {
    colors: { primary: 'violet', neutral: 'zinc' },
    button: {
      slots: { base: 'rounded-full min-h-11 justify-center duration-180', label: 'whitespace-normal' },
      compoundVariants: [{ color: 'primary', variant: 'solid', class: 'bg-on-surface text-white hover:bg-inverse-surface active:bg-on-surface focus-visible:outline-primary' }],
    },
    badge: { slots: { base: 'rounded-full' } },
    card: { slots: { root: 'rounded-[20px] shadow-sm ring-outline-variant' } },
    input: { slots: { base: 'rounded-xl min-h-11' } },
    textarea: { slots: { base: 'rounded-xl' } },
    select: { slots: { base: 'rounded-xl min-h-11', content: 'rounded-xl' } },
    selectMenu: { slots: { base: 'rounded-xl min-h-11', content: 'rounded-xl' } },
    tabs: { slots: { list: 'rounded-full', trigger: 'rounded-full min-h-11', indicator: 'rounded-full', label: 'whitespace-normal' } },
    modal: { slots: { content: 'rounded-3xl shadow-xl ring-outline-variant' } },
    popover: { slots: { content: 'rounded-2xl bg-white ring-outline-variant shadow-lg' } },
    tooltip: { slots: { content: 'rounded-lg bg-on-surface text-white' } },
    dropdownMenu: { slots: { content: 'rounded-xl ring-outline-variant', item: 'min-h-11 rounded-lg' } },
  },
})
