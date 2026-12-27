import { createRequire } from 'node:module';
import { createElement as h } from 'react';

const require = createRequire(import.meta.url);
const antd = require('antd');

// Only the portal host is unavailable in SSR. Keep Antd's actual fields and
// observe their public options, which closed dropdowns omit from the DOM.
export function inlineRequire(selects = new Map()) {
  const inlineAntd = {
    ...antd,
    Modal: ({ open, children }) => (open ? h('div', { role: 'dialog' }, children) : null),
    Select: (props) => {
      selects.set(props['aria-label'], props);
      return h(antd.Select, props);
    },
  };
  return (name) => (name === 'antd' ? inlineAntd : require(name));
}
