export const pageSizes = [10, 20, 50, 100];

export type Pagination = { current: number; pageSize: number };

export function readPagination(search: string) {
  const query = new URLSearchParams(search);
  const read = (key: string, fallback: number) => {
    const values = query.getAll(key);
    const value = Number(values[0]);
    return values.length === 1 &&
      Number.isSafeInteger(value) &&
      value > 0 &&
      String(value) === values[0]
      ? value
      : fallback;
  };
  const size = read('pageSize', 10);
  const pageSize = pageSizes.includes(size) ? size : 10;
  const page = read('page', 1);
  const current = Number.isSafeInteger(page * pageSize) ? page : 1;
  const invalid = (key: string, value: number) =>
    query.has(key) && (query.getAll(key).length !== 1 || query.get(key) !== String(value));
  return {
    current,
    pageSize,
    needsCorrection: invalid('page', current) || invalid('pageSize', pageSize),
  };
}

export function pageSearch(search: string, pagination?: Pagination) {
  // Keep unrelated parameters, including repeated keys and their original escaping.
  const parts = search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => {
      const key = new URLSearchParams(part).keys().next().value;
      return part && key !== 'page' && key !== 'pageSize';
    });
  if (pagination) parts.push(`page=${pagination.current}`, `pageSize=${pagination.pageSize}`);
  return parts.length ? `?${parts.join('&')}` : '';
}
