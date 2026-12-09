import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { getListings } from '../catalog.functions'
import { CatalogScreen } from '../components/catalog'
import { listingSearch } from '../listing-search'
import { translate } from '../i18n'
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
  validateSearch: listingSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const translated = legacySections.get(params.section)
    if (translated) throw redirect({ to: '/$section', params: { section: translated }, statusCode: 308 })
    const category = categories.find((item) => sectionUrls[item] === params.section)
    if (!category) throw notFound()
    return { category, page: await getListings({ data: { ...deps, category } }) }
  },
  head: ({ loaderData, match }) =>
    loaderData
      ? { meta: [{ title: `${translate(match.context.locale, categoryInfo[loaderData.category].name)} | Pyxida` }] }
      : {},
  component: Section,
})

function Section() {
  const { category, page } = Route.useLoaderData()
  const navigate = Route.useNavigate()
  return (
    <CatalogScreen
      key={category}
      category={category}
      page={page}
      search={Route.useSearch()}
      onSearch={(search) => navigate({ search, replace: true, resetScroll: false, viewTransition: false })}
    />
  )
}
