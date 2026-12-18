import type { history } from '@umijs/max';

export type Pagination = { current: number; pageSize: number };

type Options = Pagination & { pageSizeOptions: readonly number[] };

export function readPagination(search: string, options: Options) {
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
  const size = read('pageSize', options.pageSize);
  const pageSize = options.pageSizeOptions.includes(size) ? size : options.pageSize;
  const page = read('page', options.current);
  const current = Number.isSafeInteger(page * pageSize) ? page : options.current;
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

// Resolve Umi history lazily, including after routing has been initialized.
export function createPagination(getHistory: () => typeof history, options: Options) {
  function navigate(pagination?: Pagination, correct = false) {
    const router = getHistory();
    const { pathname, search, hash, state } = router.location;
    const next = pageSearch(search, pagination);
    if (search === next) return;
    const target = { pathname, search: next, hash };
    if (correct) router.replace(target, state);
    else router.push(target, state);
  }

  const read = (search = getHistory().location.search) => readPagination(search, options);
  return {
    readPagination: read,
    setPagination({ current, pageSize }: Pagination) {
      navigate({ current: pageSize === read().pageSize ? current : 1, pageSize });
    },
    resetPagination: () => navigate(),
    correctPagination(total?: number) {
      const { current, pageSize, needsCorrection } = read();
      const last = total === undefined ? current : Math.max(1, Math.ceil(total / pageSize));
      if (needsCorrection || current > last)
        navigate({ current: Math.min(current, last), pageSize }, true);
    },
  };
}
