// Query string encoding of axios 0.x, which the backend APIs expect: arrays as
// `key[]=v`, objects as JSON (`filter={"search_value":""}`). axios 1.x would send
// `filter[search_value]=` instead.
const encode = (val) => encodeURIComponent(val)
  .replace(/%3A/gi, ':')
  .replace(/%24/g, '$')
  .replace(/%2C/gi, ',')
  .replace(/%20/g, '+')
  .replace(/%5B/gi, '[')
  .replace(/%5D/gi, ']');

export const serializeParams = (params) => {
  if (typeof URLSearchParams !== 'undefined' && params instanceof URLSearchParams) {
    return params.toString();
  }

  const parts = [];
  Object.keys(params || {}).forEach((key) => {
    const val = params[key];
    if (val === null || typeof val === 'undefined') return;

    const isArray = Array.isArray(val);
    (isArray ? val : [val]).forEach((v) => {
      if (v instanceof Date) {
        v = v.toISOString();
      } else if (v !== null && typeof v === 'object') {
        v = JSON.stringify(v);
      }
      parts.push(`${encode(isArray ? `${key}[]` : key)}=${encode(v)}`);
    });
  });

  return parts.join('&');
};

export const paramsSerializer = { serialize: serializeParams };
