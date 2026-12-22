import { Button, type ButtonProps } from 'antd';
import { PlusOutlined, UploadOutlined, DownloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Link, type LinkProps } from 'react-router-dom';

type Kind = 'query' | 'create' | 'import' | 'export' | 'secondary' | 'danger';
const icons = {
  create: <PlusOutlined />,
  import: <UploadOutlined />,
  export: <DownloadOutlined />,
  query: <SearchOutlined />,
  secondary: null,
  danger: null,
};
export function ActionButton({
  kind,
  className = '',
  icon,
  ...props
}: ButtonProps & { kind: Kind; ref?: React.Ref<HTMLButtonElement> }) {
  return (
    <Button
      {...props}
      className={[
        kind === 'create' || kind === 'import' ? 'ndi-action-accent' : '',
        className,
      ].join(' ')}
      type={kind === 'query' ? 'primary' : 'default'}
      danger={kind === 'danger'}
      icon={icon ?? icons[kind]}
    />
  );
}
export function ActionLink({
  kind,
  children,
  ...props
}: LinkProps & { kind: 'create' | 'import' }) {
  return (
    <Link {...props} className="ndi-action-accent">
      {icons[kind]}
      {children}
    </Link>
  );
}
