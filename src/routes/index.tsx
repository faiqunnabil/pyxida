import { createFileRoute } from '@tanstack/react-router'
import { getListings } from '../catalog.functions'
import { CatalogScreen } from '../components/catalog'
import { listingSearch } from '../listing-search'

export const Route = createFileRoute('/')({
  validateSearch: listingSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getListings({ data: deps }),
  component: Home,
})

function Home() {
  const navigate = Route.useNavigate()
  return (
    <CatalogScreen
      page={Route.useLoaderData()}
      search={Route.useSearch()}
      onSearch={(search) => navigate({ search, replace: true, resetScroll: false, viewTransition: false })}
    />
  )
}
