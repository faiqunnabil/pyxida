import { createFileRoute, notFound } from '@tanstack/react-router'
import { useState } from 'react'
import { getCompany } from '../catalog.functions'
import { ResultItem } from '../components/catalog'

export const Route = createFileRoute('/company/$slug')({
  loader: async ({ params }) => {
    const company = /^[a-z0-9-]{1,100}$/.test(params.slug) ? await getCompany({ data: { slug: params.slug } }) : null
    if (!company) throw notFound()
    return company
  },
  head: ({ loaderData }) => (loaderData ? { meta: [{ title: `${loaderData.organization} | Pyxida` }] } : {}),
  component: Company,
})

function Company() {
  const { organization, items } = Route.useLoaderData()
  const [now] = useState(() => Date.now())
  return (
    <main className="wrap detail" id="main" tabIndex={-1}>
      <p className="label">Organization</p>
      <h1>{organization}</h1>
      <p>
        {items.length} verified {items.length === 1 ? 'opportunity' : 'opportunities'} open now.
      </p>
      <ul className="result-list">
        {items.map((item) => (
          <ResultItem key={item.id} item={item} now={now} />
        ))}
      </ul>
    </main>
  )
}
