// 固定操作列覆盖的部分不参与文本展示，保留原列宽和横向滚动范围。
export function fitVisibleColumn(root: HTMLDivElement | null) {
  if (!root) return;
  let frame = 0;
  let previous: HTMLElement[] = [];
  const measure = () => {
    const header = root.querySelector('.personalized-table-wrap thead');
    const edge = header?.querySelector('th.ant-table-cell-fix-end')?.getBoundingClientRect().left;
    const cells = header?.querySelectorAll<HTMLElement>(
      'th[data-column-id]:not(.ant-table-cell-fix-start)',
    );
    const partial =
      edge && cells
        ? Array.from(cells).find((cell) => {
            const box = cell.getBoundingClientRect();
            return box.left < edge && box.right > edge + 1;
          })
        : undefined;
    const width =
      partial && edge ? Math.max(0, edge - partial.getBoundingClientRect().left - 20) : 0;
    if (previous[0] !== partial) {
      previous.forEach((cell) => cell.style.removeProperty('--visible-column'));
      previous = partial
        ? Array.from(
            root.querySelectorAll<HTMLElement>(
              '.personalized-table-wrap [data-column-id="' +
                CSS.escape(partial.dataset.columnId ?? '') +
                '"]',
            ),
          )
        : [];
    }
    previous.forEach((cell) => cell.style.setProperty('--visible-column', width + 'px'));
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  };
  const resize = new ResizeObserver(schedule);
  resize.observe(root);
  const updates = new MutationObserver(() => {
    previous.forEach((cell) => cell.style.removeProperty('--visible-column'));
    previous = [];
    schedule();
  });
  updates.observe(root, { childList: true, subtree: true });
  root.addEventListener('scroll', schedule, true);
  return () => {
    cancelAnimationFrame(frame);
    updates.disconnect();
    resize.disconnect();
    root.removeEventListener('scroll', schedule, true);
  };
}
