// Stateless fixtures shared by the loopback server and the browser demo.
const pets = [
  {
    id: 10,
    name: 'doggie',
    category: { id: 1, name: 'Dogs' },
    photoUrls: [],
    tags: [{ id: 1, name: 'friendly' }],
    status: 'available',
  },
  {
    id: 11,
    name: 'Pepper',
    category: { id: 2, name: 'Cats' },
    photoUrls: [],
    tags: [{ id: 2, name: 'quiet' }],
    status: 'pending',
  },
]
const order = { id: 10, petId: 10, quantity: 1, status: 'approved', complete: true }
const user = {
  id: 10,
  username: 'theUser',
  firstName: 'James',
  lastName: 'Smith',
  email: 'james@example.com',
  userStatus: 1,
}

export function petstore(url: URL, method: string, body: object): [number, object] {
  const [group, key, action] = url.pathname.slice('/demo/petstore/'.length).split('/')
  const missing: [number, object] = [404, { error: 'Not found' }]
  if (group === 'pet') {
    if (key === 'findByStatus') {
      const status = url.searchParams.get('status')
      return [200, pets.filter((p) => !status || p.status === status)]
    }
    if (key === 'findByTags') {
      const tags = url.searchParams.getAll('tags').flatMap((v) => v.split(','))
      return [200, pets.filter((p) => p.tags.some((tag) => tags.includes(tag.name)))]
    }
    if (!key) return [200, { ...pets[0], ...body }]
    const pet = pets.find((p) => p.id === Number(key))
    if (!pet) return missing
    if (action === 'uploadImage') return [200, { code: 200, type: 'demo', message: 'Simulated upload' }]
    if (method === 'DELETE') return [200, { deleted: pet.id }]
    return [200, { ...pet, ...Object.fromEntries(url.searchParams) }]
  }
  if (group === 'store') {
    if (key === 'inventory') return [200, { available: 1, pending: 1, sold: 0 }]
    if (key !== 'order' || (action && Number(action) !== order.id)) return missing
    return [200, method === 'DELETE' ? { deleted: order.id } : { ...order, ...body }]
  }
  if (group === 'user') {
    if (key === 'login' || key === 'logout') return [200, { message: 'Simulated ' + key }]
    if (key === 'createWithList') return [200, Array.isArray(body) ? body : [user]]
    if (key && key !== user.username) return missing
    return [200, method === 'DELETE' ? { deleted: key } : { ...user, ...body }]
  }
  return missing
}
