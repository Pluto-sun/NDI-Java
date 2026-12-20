import { Component, type ReactNode } from 'react';
import { Button, Result } from 'antd';

export class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Result
        status="error"
        title="页面加载失败"
        subTitle="请重试，或通过导航打开其他页面。"
        extra={<Button onClick={() => this.setState({ failed: false })}>重试</Button>}
      />
    ) : (
      this.props.children
    );
  }
}
