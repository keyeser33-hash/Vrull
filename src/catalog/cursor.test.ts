import { catalogCursorFilter } from './cursor'

describe('kursori i faqosjes së Listës', () => {
  it('kërkon versionet më të mëdha, ose të njëjtin version me ID më të madhe', () => {
    expect(catalogCursorFilter({ version: 7, id: 'usda-fdc-12' })).toBe('list_version.gt.7,and(list_version.eq.7,id.gt."usda-fdc-12")')
  })

  it('ID-ja me presje, kllapa ose thonjëza mbetet brenda thonjëzave', () => {
    expect(catalogCursorFilter({ version: 1, id: 'a,b)"c\\d' })).toBe('list_version.gt.1,and(list_version.eq.1,id.gt."a,b)\\"c\\\\d")')
  })
})
