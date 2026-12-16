import { Route, Routes } from 'react-router-dom';
import { Layout } from './components';
import { Home, Profile, Trainers } from './pages/Public';
import { Book, Pay } from './pages/Booking';
import { Auth } from './pages/Auth';
import { Account } from './pages/Account';
import { AdminDash, CustomerDash, TrainerDash } from './pages/Dashboards';
export default function App() {
  return (
    <Routes><Route element={<Layout />}>
      <Route index element={<Home />} /><Route path="trainers" element={<Trainers />} /><Route path="trainers/:id" element={<Profile />} />
      <Route path="login" element={<Auth />} /><Route path="account" element={<Account />} /><Route path="book/:id" element={<Book />} /><Route path="pay/:code" element={<Pay />} />
      <Route path="customer/dashboard" element={<CustomerDash />} /><Route path="trainer/dashboard" element={<TrainerDash />} /><Route path="admin/dashboard" element={<AdminDash />} />
      <Route path="*" element={<p className="p-8 text-center">Page not found.</p>} />
    </Route></Routes>
  );
}
