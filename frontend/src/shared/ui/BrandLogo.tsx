/** 保留原图颜色和透明背景，通过展示容器消化图片自身留白。 */
export function BrandLogo({ login = false }: { login?: boolean }) {
  return (
    <div
      className={`brand brand-with-logo ${login ? 'brand-login' : ''}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        maxWidth: '100%',
        paddingBottom: 12,
      }}
    >
      <div
        className="brand-logo-frame"
        style={{
          width: login ? 300 : 180,
          height: login ? 180 : 108,
          maxWidth: '100%',
          position: 'relative',
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        <img
          src="/brand-logo.png"
          alt="联通格物"
          style={{
            position: 'absolute',
            width: login ? 300 : 200,
            height: 'auto',
            maxWidth: 'none',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
          }}
        />
      </div>
      <small style={{ color: '#666', fontSize: 12 }}>工业三化运营管理平台</small>
    </div>
  );
}
