import { render } from '@testing-library/react'
import { MARK_PATH, VrullMark } from './logo'

// Shenja e Vrullit: `tools/app-icon/build.mjs` lexon rrugën e shkruar te `<path d="…">`, dhe logoja e hapjes
// (V141) e vizaton nga `MARK_PATH`; të dyja duhet të jenë e njëjta rrugë.
describe('VrullMark', () => {
  it('rruga e vizatuar është `MARK_PATH`', () => {
    const { container } = render(<VrullMark />)
    expect(container.querySelector('path')).toHaveAttribute('d', MARK_PATH)
  })
})
