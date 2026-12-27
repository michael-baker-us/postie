import type { Entry } from '../src/model.ts'
import { petstore } from './petstore.ts'

// A small, stateless loopback API for trying the editor and runner offline.
const products = [
  {
    id: 1,
    name: 'Wireless Headphones',
    category: 'Electronics',
    price: 129.99,
    inStock: true,
    rating: 4.8,
  },
  {
    id: 2,
    name: 'Mechanical Keyboard',
    category: 'Electronics',
    price: 89.95,
    inStock: true,
    rating: 4.6,
  },
  { id: 3, name: 'Canvas Backpack', category: 'Accessories', price: 64.5, inStock: false, rating: 4.4 },
  { id: 4, name: 'Ceramic Mug', category: 'Home', price: 15, inStock: true, rating: 4.9 },
  { id: 5, name: 'Desk Lamp', category: 'Home', price: 42.99, inStock: true, rating: 4.2 },
]
const resources = {
  products,
  orders: [
    { id: 1, productId: 2, quantity: 1, status: 'shipped' },
    { id: 2, productId: 3, quantity: 2, status: 'pending' },
  ],
  customers: [
    { id: 1, name: 'Taylor Brooks' },
    { id: 2, name: 'Jamie Jones' },
  ],
  payments: [{ id: 1, amount: 89.95, currency: 'USD', status: 'paid' }],
  auth: [{ id: 1, token: 'postie-demo-token' }],
}

export function demo(url: URL, method: string, body: object): [number, object] {
  const [, , resource, id] = url.pathname.split('/')
  if (resource === 'petstore') return petstore(url, method, body)
  const items = Object.hasOwn(resources, resource) && resources[resource as keyof typeof resources]
  const item = items && items.find((x) => x.id === Number(id))
  if (!items || (id && !item)) return [404, { error: 'Not found' }]
  if (method === 'DELETE') return [200, { deleted: true, id: Number(id) }]
  if (method === 'POST') return [201, { id: items.length + 1, ...body }]
  if (item) return [200, { ...item, ...body }]
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
  const limit = Math.max(1, Number(url.searchParams.get('limit')) || 10)
  return [200, { data: items.slice((page - 1) * limit, page * limit), page, limit, total: items.length }]
}

const folder = (id: string, name: string, ...item: Entry[]): Entry => ({ id, name, item })
const request = (id: string, name: string, method: string, path: string, body?: object) => ({
  id,
  name,
  request: {
    method,
    url: '{{baseUrl}}/' + path,
    header: [{ key: 'Accept', value: 'application/json' }],
    ...(body && {
      body: { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } },
    }),
  },
})

export const firstRequest = {
  ...request('list-products', 'Get all products', 'GET', 'products?page=1&limit=10'),
  params: [
    { key: 'page', value: '1', description: 'Page number' },
    { key: 'limit', value: '10', description: 'Items per page' },
  ],
  event: [
    {
      listen: 'test',
      script: {
        type: 'text/javascript',
        exec: [
          'pm.test("Status code is 200", () => {',
          '    pm.response.to.have.status(200);',
          '});',
          '',
          'pm.test("Products are returned as an array", () => {',
          '    pm.expect(pm.response.json().data).to.be.an("array");',
          '});',
        ],
      },
    },
  ],
}
export const samples: Entry[] = [
  folder(
    'store',
    'Storefront API',
    folder(
      'products',
      'Products',
      firstRequest,
      request('get-product', 'Get product by ID', 'GET', 'products/1'),
      request('create-product', 'Create product', 'POST', 'products', {
        name: 'Travel Pouch',
        price: 24.99,
      }),
      request('update-product', 'Update product', 'PUT', 'products/1', { price: 149.99 }),
      request('delete-product', 'Delete product', 'DELETE', 'products/1'),
    ),
    folder(
      'orders',
      'Orders',
      request('list-orders', 'Get all orders', 'GET', 'orders'),
      request('get-order', 'Get order by ID', 'GET', 'orders/1'),
      request('create-order', 'Create order', 'POST', 'orders', { productId: 1, quantity: 2 }),
    ),
    folder(
      'customers',
      'Customers',
      request('list-customers', 'Get all customers', 'GET', 'customers'),
      request('get-customer', 'Get customer by ID', 'GET', 'customers/1'),
    ),
  ),
  folder(
    'auth',
    'Authentication',
    request('login', 'Log in', 'POST', 'auth', { username: 'demo' }),
    request('profile', 'Get profile', 'GET', 'auth/1'),
  ),
  folder(
    'payments',
    'Payments API',
    request('list-payments', 'List payments', 'GET', 'payments'),
    request('get-payment', 'Get payment', 'GET', 'payments/1'),
  ),
]
export const development = {
  id: 'development',
  name: 'Development',
  values: [{ key: 'baseUrl', value: '{{postieOrigin}}/demo' }],
}
