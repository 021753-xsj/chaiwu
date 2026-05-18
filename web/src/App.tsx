import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { ConfigProvider, Layout, Menu, App as AntApp } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { CarryOutOutlined } from '@ant-design/icons';
import TravelList from './pages/travel/index';
import TravelForm from './pages/travel/form';
import TravelDetail from './pages/travel/detail';

const { Header, Content } = Layout;

const AppLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ background: '#fff', padding: '0 24px', display: 'flex', alignItems: 'center', borderBottom: '1px solid #f0f0f0' }}>
        <div style={{ fontSize: 18, fontWeight: 600, marginRight: 40, whiteSpace: 'nowrap' }}>企业差旅管理系统</div>
        <Menu mode="horizontal" selectedKeys={[location.pathname]} items={[{ key: '/travel', icon: <CarryOutOutlined />, label: '差旅管理' }]}
          onClick={({ key }) => navigate(key)} style={{ flex: 1, border: 'none' }} />
      </Header>
      <Content style={{ padding: 24, background: '#f5f5f5' }}>
        <Routes>
          <Route path="/travel" element={<TravelList />} />
          <Route path="/travel/create" element={<TravelForm />} />
          <Route path="/travel/:id" element={<TravelDetail />} />
          <Route path="/travel/:id/edit" element={<TravelForm />} />
          <Route path="*" element={<Navigate to="/travel" replace />} />
        </Routes>
      </Content>
    </Layout>
  );
};

const App: React.FC = () => (
  <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#1677ff' } }}>
    <AntApp>
      <BrowserRouter>
        <AppLayout />
      </BrowserRouter>
    </AntApp>
  </ConfigProvider>
);

export default App;
