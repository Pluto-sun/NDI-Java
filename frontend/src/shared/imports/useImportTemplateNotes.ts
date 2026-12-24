import { useEffect, useState } from 'react';
import type { ImportTemplateFieldNote } from './context';
import {
  importTemplatesApi,
  toTemplateFieldNotes,
  type ImportTemplateKey,
} from './importTemplateApi';

/**
 * 读取指定导入模板的后端已生效自定义备注，供导入向导页折叠说明区展示。
 * 接口异常时静默降级为 undefined，不阻断导入主流程。
 */
export function useImportTemplateNotes(
  templateKey?: ImportTemplateKey,
): ImportTemplateFieldNote[] | undefined {
  const [notes, setNotes] = useState<ImportTemplateFieldNote[] | undefined>(undefined);

  useEffect(() => {
    if (!templateKey) {
      setNotes(undefined);
      return;
    }
    const controller = new AbortController();
    importTemplatesApi
      .readActive(templateKey, controller.signal)
      .then((config) => {
        if (!controller.signal.aborted) {
          setNotes(toTemplateFieldNotes(config));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setNotes(undefined);
        }
      });
    return () => {
      controller.abort();
    };
  }, [templateKey]);

  return notes;
}
