import { App } from 'antd';
import { useEffect, useState } from 'react';
import { formalApi, type FormalReference } from './api';
export function useFormalReference() {
  const { message } = App.useApp();
  const [reference, setReference] = useState<FormalReference>({
    provinces: [],
    cities: [],
    industries: {},
  });
  useEffect(() => {
    let active = true;
    formalApi
      .reference()
      .then((data) => {
        if (active) setReference(data);
      })
      .catch((e: Error) => {
        if (active) message.error(e.message);
      });
    return () => {
      active = false;
    };
  }, [message]);
  return reference;
}
