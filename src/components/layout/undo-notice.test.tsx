import { act, render, screen } from '@testing-library/react'
import { undoNotice } from '@/lib/undo-notice'
import { pageFoot } from '@/lib/page-foot'
import { UndoNotice } from './undo-notice'

// V222d: njoftimi me "Zhbëj" rri mbi rripin e ngjitur poshtë faqes, jo mbi butonin e tij.
describe('njoftimi me "Zhbëj" dhe rripi i faqes', () => {
  afterEach(() => act(() => undoNotice.clear()))

  it('lartësia e rripit hyn te vendi i njoftimit dhe del me rripin', () => {
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(65)
    const root = document.documentElement
    const { rerender } = render(<div ref={pageFoot}>Rripi</div>)
    expect(root.style.getPropertyValue('--page-foot')).toBe('65px')
    rerender(<p />)
    expect(root.style.getPropertyValue('--page-foot')).toBe('')
    height.mockRestore()
  })

  it.each([true, false])('me tab-bar %s njoftimi e shton lartësinë e rripit', (tabBar) => {
    render(<UndoNotice tabBar={tabBar} />)
    act(() => undoNotice.show('Stërvitja u fshi', async () => {}))
    expect(screen.getByRole('status').parentElement!.className).toContain('var(--page-foot,0px)')
  })
})
