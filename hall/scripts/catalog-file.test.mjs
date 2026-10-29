import assert from 'node:assert/strict'
import { findArtifact, mediaUrls, sanitizeCatalog } from './catalog-file.mjs'

const doc = sanitizeCatalog({
  presidents: [
    {
      id: 1,
      name: 'Br. Rafael S. Donato, FSC',
      service: '1987 - 1994',
      icon: '👤',
      biography: '',
      photo_url: '/assets/catalog/presidents/br-donato.jpg',
    },
  ],
  artifacts: [
    {
      id: 4,
      id_code: 'rd246',
      title: 'Plaque',
      description: 'A plaque.',
      image_url: '/assets/catalog/RD246.png',
      model_url: '/models/catalog/RD246.glb?v=meshopt1',
      owner_name: 'Br. Rafael S. Donato, FSC',
      year_acquired: '2009',
      country_of_origin: '',
      artifact_type: '',
      subtitle: '',
      icon: '🏺',
      president_id: 1,
      tags: [{ slug: '2009', label: '2009', kind: 'year', source: 'auto' }],
    },
  ],
})

assert.equal(findArtifact(doc, 'RD246').title, 'Plaque')
assert.equal(findArtifact({ artifacts: [{ id_code: 'AG186', title: 'Paired AG' }] }, 'AG185').title, 'Paired AG')
assert.equal(findArtifact({ artifacts: [{ id_code: 'FDR010', title: 'FDR plate' }] }, 'FDR0010').title, 'FDR plate')
assert.deepEqual(mediaUrls(doc).filter((url) => /^https?:/i.test(url)), [])
assert.deepEqual(doc.translations, {})

const withTx = sanitizeCatalog({
  presidents: doc.presidents,
  artifacts: doc.artifacts,
  translations: { es: { Plaque: 'Placa' } },
})
assert.equal(withTx.translations.es.Plaque, 'Placa')

assert.throws(() =>
  sanitizeCatalog({
    presidents: [],
    artifacts: [
      {
        id: 1,
        id_code: 'AG001',
        title: 'X',
        description: '',
        image_url: 'https://ifsdbbmgpvysbfsrqvhi.supabase.co/storage/v1/object/public/a.png',
        model_url: '',
        owner_name: '',
        year_acquired: '',
        country_of_origin: '',
        artifact_type: '',
        subtitle: '',
        icon: '🏺',
        president_id: null,
        tags: [],
      },
    ],
  }),
)
