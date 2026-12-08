import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { getCatalog } from '../catalog.functions'
import { CatalogScreen } from '../components/catalog'
import { categories, categoryInfo, sectionUrls } from '../opportunity'

const legacySections = new Map([
  ['magang', sectionUrls.internship],
  ['purnawaktu', sectionUrls['full-time']],
  ['kontrak', sectionUrls.contract],
  ['konferensi', sectionUrls.conference],
  ['pertukaran-pelajar', sectionUrls.exchange],
  ['peluang-lainnya', sectionUrls.other],
])

export const Route = createFileRoute('/$section')({
  loader: async ({ params }) => {
    const translated = legacySections.get(params.section)
    if (translated) throw redirect({ to: '/$section', params: { section: translated }, statusCode: 308 })
    const category = categories.find((item) => sectionUrls[item] === params.section)
    if (!category) throw notFound()
    return { category, catalog: await getCatalog() }
  },
  head: ({ loaderData }) =>
    loaderData ? { meta: [{ title: `${categoryInfo[loaderData.category].name} | Pyxida` }] } : {},
  component: Section,
})

function Section() {
  const { category, catalog } = Route.useLoaderData()
  return <CatalogScreen key={category} category={category} catalog={catalog} />
}
