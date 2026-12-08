import { createFileRoute } from '@tanstack/react-router'
import { getCatalog } from '../catalog.functions'
import { CatalogScreen } from '../components/catalog'

export const Route = createFileRoute('/')({
  loader: () => getCatalog(),
  component: Home,
})

function Home() {
  return <CatalogScreen catalog={Route.useLoaderData()} />
}
