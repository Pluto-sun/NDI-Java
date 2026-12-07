import { Link } from 'react-router-dom';
/** 直接运行开发前端或未配置代理时，提供明确的返回入口。 */
export function GewuUnavailablePage() {
  return (
    <section className="panel">
      <h2>格物能力指标驾驶舱暂不可用</h2>
      <p>请联系管理员确认驾驶舱接入状态，或稍后重试。</p>
      <div className="inline-actions">
        <button type="button" className="secondary-button" onClick={() => window.location.reload()}>
          重试
        </button>
        <Link className="secondary-button" to="/workbench/capability">
          返回能力指标统计
        </Link>
      </div>
    </section>
  );
}
