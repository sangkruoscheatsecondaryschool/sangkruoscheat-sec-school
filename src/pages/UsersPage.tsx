import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import { km } from '@/locales/km';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import {
  UserPlus,
  Lock,
  Search,
  CheckCircle2,
  X,
  AlertTriangle,
  Edit,
  Trash2,
} from 'lucide-react';
import { UserRole } from '@/types/database.types';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { getAllClassMonitors } from '@/services/classMonitorService';

interface UserAccount {
  id: string;
  name: string;
  username: string;
  email?: string;
  role: UserRole;
  isTeacher: boolean;
  phone: string;
  monitorClassName?: string;
}


export function UsersPage() {
  const { isSuperAdmin, profile } = useAuth();
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [, setLoading] = useState(true);
  const [, setSaving] = useState(false);
  const [password, setPassword] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const [{ data, error }, monitorRegistry] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name_kh, username, email, role, is_teacher, phone')
        .order('created_at', { ascending: true }),
      getAllClassMonitors(),
    ]);

    const monitorByUsername = new Map<string, string>();
    Object.values(monitorRegistry || {}).forEach((m) => {
      if (m.username) {
        monitorByUsername.set(m.username.trim().toLowerCase(), m.className);
      }
    });

    if (!error && data) {
      setUsers(
        data.map((p) => {
          const cleanUser = (p.username || '').trim().toLowerCase();
          const emailPrefix = (p.email || '').split('@')[0]?.trim().toLowerCase();
          const matchedClass = monitorByUsername.get(cleanUser) || monitorByUsername.get(emailPrefix);
          const effectiveRole: UserRole =
            p.role === 'class_monitor' || (matchedClass && !p.is_teacher)
              ? 'class_monitor'
              : p.role === 'assistant'
              ? 'secretary'
              : (p.role as UserRole);

          return {
            id: p.id,
            name: p.full_name_kh,
            username: p.username || '',
            email: p.email || undefined,
            role: effectiveRole,
            isTeacher: Boolean(p.is_teacher),
            phone: p.phone || '',
            monitorClassName: matchedClass,
          };
        })
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState('all');

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('teacher');
  const [isTeacher, setIsTeacher] = useState(false);
  const [userToDelete, setUserToDelete] = useState<UserAccount | null>(null);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = searchTerm.trim().toLowerCase();
      const matchSearch =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.phone.includes(q);

      const matchRole = selectedRole === 'all' || u.role === selectedRole;
      return matchSearch && matchRole;
    });
  }, [users, searchTerm, selectedRole]);

  const handleOpenAdd = () => {
    setEditingUser(null);
    setName('');
    setUsername('');
    setEmail('');
    setPassword('');
    setPhone('');
    setRole('teacher');
    setIsTeacher(true);
    setModalOpen(true);
  };

  const handleOpenEdit = (u: UserAccount) => {
    setEditingUser(u);
    setName(u.name);
    setUsername(u.username);
    setEmail(u.email || '');
    setPassword('');
    setPhone(u.phone);
    setRole(u.role);
    setIsTeacher(u.isTeacher);
    setModalOpen(true);
  };

  const isMissingSecretaryEnum = (err: unknown) => {
    const msg = String((err as { message?: string } | null)?.message || err || '').toLowerCase();
    return msg.includes('secretary') && (msg.includes('enum') || msg.includes('user_role') || msg.includes('invalid input value'));
  };

  const handleRoleChangeDirect = async (id: string, newRole: UserRole) => {
    if (!isSuperAdmin) {
      alert('មានតែ Super Admin ប៉ុណ្ណោះដែលអាចកែប្រែតួនាទីបាន!');
      return;
    }
    let { error } = await supabase.from('profiles').update({ role: newRole }).eq('id', id);
    if (error && newRole === 'secretary' && isMissingSecretaryEnum(error)) {
      const retry = await supabase.from('profiles').update({ role: 'assistant' }).eq('id', id);
      error = retry.error;
    }
    if (error) {
      showToast(`កែប្រែតួនាទីមិនបាន: ${error.message}`);
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role: newRole } : u)));
    showToast('បានកែប្រែតួនាទីដោយជោគជ័យ');
  };

  const handleToggleTeacherDirect = async (id: string) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    const { error } = await supabase.from('profiles').update({ is_teacher: !target.isTeacher }).eq('id', id);
    if (error) {
      showToast(`កែប្រែមិនបាន: ${error.message}`);
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, isTeacher: !u.isTeacher } : u)));
    showToast('បានកែប្រែសិទ្ធិបង្រៀន (is_teacher)');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !username.trim()) {
      alert('សូមបំពេញឈ្មោះ និងឈ្មោះគណនី (Username)');
      return;
    }
    setSaving(true);
    try {
      if (editingUser) {
        const cleanUsername = username.trim().toLowerCase();
        const cleanEmail = email.trim().toLowerCase() || `${cleanUsername}@school.local`;

        let { error } = await supabase
          .from('profiles')
          .update({
            full_name_kh: name.trim(),
            username: cleanUsername,
            email: cleanEmail,
            phone: phone.trim() || null,
            role,
            is_teacher: isTeacher,
          })
          .eq('id', editingUser.id);
        if (error && role === 'secretary' && isMissingSecretaryEnum(error)) {
          const retry = await supabase
            .from('profiles')
            .update({
              full_name_kh: name.trim(),
              username: cleanUsername,
              email: cleanEmail,
              phone: phone.trim() || null,
              role: 'assistant',
              is_teacher: isTeacher,
            })
            .eq('id', editingUser.id);
          error = retry.error;
        }
        if (error) throw error;

        if (password) {
          if (supabaseAdmin) {
            // Admin client directly upserts the user in auth.users
            const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(editingUser.id);
            if (userRes?.user) {
              const { error: upErr } = await supabaseAdmin.auth.admin.updateUserById(editingUser.id, {
                password,
                email: cleanEmail,
              });
              if (upErr) throw upErr;
            } else {
              const { error: crErr } = await supabaseAdmin.auth.admin.createUser({
                id: editingUser.id,
                email: cleanEmail,
                password,
                email_confirm: true,
              });
              if (crErr) throw crErr;
            }
          } else {
            // Fallback to RPC admin_reset_password
            const { error: pwErr } = await supabase.rpc('admin_reset_password', {
              p_user_id: editingUser.id,
              p_new_password: password,
            });
            if (pwErr) throw pwErr;
          }
        }
        showToast(`បានកែប្រែគណនី "${name}" ដោយជោគជ័យ`);
      } else {
        if (!email.trim() || password.length < 6) {
          alert('សូមបញ្ចូលអ៊ីមែល និងពាក្យសម្ងាត់យ៉ាងតិច ៦ តួអក្សរ');
          setSaving(false);
          return;
        }

        if (supabaseAdmin) {
          const { data: newAuth, error: authErr } = await supabaseAdmin.auth.admin.createUser({
            email: email.trim(),
            password: password,
            email_confirm: true,
          });
          if (authErr) throw authErr;
          if (newAuth.user) {
            let { error: profErr } = await supabase.from('profiles').insert({
              id: newAuth.user.id,
              full_name_kh: name.trim(),
              username: username.trim().toLowerCase(),
              email: email.trim().toLowerCase(),
              phone: phone.trim() || null,
              role,
              is_teacher: isTeacher,
            });
            if (profErr && role === 'secretary' && isMissingSecretaryEnum(profErr)) {
              const retry = await supabase.from('profiles').insert({
                id: newAuth.user.id,
                full_name_kh: name.trim(),
                username: username.trim().toLowerCase(),
                email: email.trim().toLowerCase(),
                phone: phone.trim() || null,
                role: 'assistant',
                is_teacher: isTeacher,
              });
              profErr = retry.error;
            }
            if (profErr) throw profErr;
          }
        } else {
          let { error } = await supabase.rpc('admin_create_user', {
            p_email: email.trim(),
            p_password: password,
            p_username: username.trim(),
            p_full_name_kh: name.trim(),
            p_role: role,
            p_is_teacher: isTeacher,
            p_phone: phone.trim() || null,
          });
          if (error && role === 'secretary' && isMissingSecretaryEnum(error)) {
            const retry = await supabase.rpc('admin_create_user', {
              p_email: email.trim(),
              p_password: password,
              p_username: username.trim(),
              p_full_name_kh: name.trim(),
              p_role: 'assistant',
              p_is_teacher: isTeacher,
              p_phone: phone.trim() || null,
            });
            error = retry.error;
          }
          if (error) throw error;
        }
        showToast(`បានបង្កើតគណនី "${name}" ដោយជោគជ័យ`);
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err: any) {
      alert(`បរាជ័យ: ${err?.message || err}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!userToDelete) return;
    const { error } = await supabase.rpc('admin_delete_user', { p_user_id: userToDelete.id });
    if (error) {
      showToast(`លុបមិនបាន: ${error.message}`);
    } else {
      showToast(`បានលុបគណនី "${userToDelete.name}" ហើយ`);
      await loadUsers();
    }
    setUserToDelete(null);
  };

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 animate-in slide-in-from-bottom-3 duration-200 text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMsg}</span>
          <button onClick={() => setToastMsg(null)} className="ml-2 text-slate-400 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
            {km.nav.userManagement}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            កំណត់សិទ្ធិ និងតួនាទីអ្នកប្រើប្រាស់ (មានតែ Super Admin ទើបអាចប្តូរតួនាទីអ្នកដទៃបាន)
          </p>
        </div>

        {isSuperAdmin && (
          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
          >
            <UserPlus className="h-4 w-4 mr-1.5" />
            បន្ថែមគណនីថ្មី
          </Button>
        )}
      </div>

      {/* Security alert if not super admin */}
      {!isSuperAdmin && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center space-x-2.5">
          <Lock className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            លោកអ្នកកំពុងប្រើប្រាស់ក្នុងនាមជា Principal/Assistant ឬ Teacher ដូច្នេះលោកអ្នកអាចមើលបាន ប៉ុន្តែមិនអាចកែប្រែតួនាទីអ្នកដទៃបានឡើយ។
          </span>
        </div>
      )}

      {/* Search & Filters */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative sm:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="ស្វែងរកតាមឈ្មោះ Username ឬលេខទូរស័ព្ទ..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 text-xs"
              />
            </div>

            <div>
              <Select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="text-xs"
              >
                <option value="all">តួនាទីទាំងអស់</option>
                <option value="admin">Super Admin</option>
                <option value="principal">នាយកសាលា (Principal)</option>
                <option value="secretary">លេខាធិការ (Secretary)</option>
                <option value="teacher">គ្រូបង្រៀន (Teacher)</option>
                <option value="librarian">បណ្ណារក្ស (Librarian)</option>
                <option value="class_monitor">ប្រធានថ្នាក់ (Class Monitor)</option>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="border-slate-200 overflow-hidden shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="w-12 text-center text-xs">ល.រ</TableHead>
              <TableHead className="text-xs">ឈ្មោះអ្នកប្រើប្រាស់</TableHead>
              <TableHead className="text-xs">Username / អ៊ីមែល</TableHead>
              <TableHead className="text-xs">លេខទូរស័ព្ទ</TableHead>
              <TableHead className="text-xs">តួនាទី (Role)</TableHead>
              <TableHead className="text-center text-xs">សិទ្ធិបង្រៀន (is_teacher)</TableHead>
              <TableHead className="text-right text-xs">សកម្មភាព</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredUsers.map((u, idx) => (
              <TableRow key={u.id} className="hover:bg-slate-50/60 transition-colors">
                <TableCell className="text-center font-sans text-xs text-slate-400">
                  {toKhmerNum(idx + 1)}
                </TableCell>
                <TableCell className="text-xs font-bold text-slate-900">
                  {u.name}
                </TableCell>
                <TableCell className="font-sans text-xs text-slate-600">
                  <span className="font-semibold text-blue-700 block">@{u.username}</span>
                  {u.email && <span className="text-[11px] text-slate-400 block">{u.email}</span>}
                </TableCell>
                <TableCell className="font-sans text-xs text-slate-600">
                  {u.phone}
                </TableCell>
                <TableCell>
                  {isSuperAdmin ? (
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChangeDirect(u.id, e.target.value as UserRole)}
                      className="text-xs font-semibold py-1 px-2.5 rounded-lg border border-slate-300 bg-white cursor-pointer hover:border-blue-500"
                    >
                      <option value="admin">Super Admin</option>
                      <option value="principal">នាយកសាលា (Principal)</option>
                      <option value="secretary">លេខាធិការ (Secretary)</option>
                      <option value="teacher">គ្រូបង្រៀន (Teacher)</option>
                      <option value="librarian">បណ្ណារក្ស (Librarian)</option>
                      <option value="class_monitor">ប្រធានថ្នាក់ (Class Monitor)</option>
                    </select>
                  ) : (
                    <Badge variant="outline" className="font-semibold text-xs">
                      {u.role === 'admin'
                        ? 'Super Admin'
                        : u.role === 'principal'
                        ? 'នាយកសាលា'
                        : u.role === 'secretary' || u.role === 'assistant'
                        ? 'លេខាធិការ'
                        : u.role === 'teacher'
                        ? 'គ្រូបង្រៀន'
                        : u.role === 'class_monitor'
                        ? 'ប្រធានថ្នាក់'
                        : 'បណ្ណារក្ស'}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-center">
                  {u.role === 'class_monitor' ? (
                    <Badge className="text-[10px] bg-blue-100 text-blue-800 border-blue-200 hover:bg-blue-100">
                      ប្រធានថ្នាក់{u.monitorClassName ? ` (${u.monitorClassName})` : ''}
                    </Badge>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleTeacherDirect(u.id)}
                      className="inline-flex items-center gap-1 cursor-pointer"
                    >
                    {u.isTeacher ? (
                      <Badge variant="success" className="text-[10px]">
                        បាទ / ចាស (Teacher)
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">
                        ទេ (Non-teaching)
                      </Badge>
                    )}
                    </button>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end space-x-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(u)}
                      className="p-1.5 text-slate-400 hover:text-amber-600 rounded"
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    {isSuperAdmin && u.id !== profile?.id && (
                      <button
                        type="button"
                        onClick={() => setUserToDelete(u)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-slate-900 font-moul text-sm">
                {editingUser ? 'កែប្រែគណនី' : 'បន្ថែមគណនីថ្មី'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ឈ្មោះពេញ (*)
                </label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ឧ. សួង វ៉ាន់ដេត"
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Username (*)
                  </label>
                  <Input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="vandet"
                    className="font-sans text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    លេខទូរស័ព្ទ
                  </label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="012 345 678"
                    className="font-sans text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  អ៊ីមែល (បើគ្មាន ប្រព័ន្ធនឹងកំណត់ស្វ័យប្រវត្តិ @school.local)
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={`${username || 'user'}@school.local`}
                  className="font-sans text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {editingUser ? 'ពាក្យសម្ងាត់ថ្មី (ទុកទទេប្រសិនបើមិនប្តូរ)' : 'ពាក្យសម្ងាត់ (*)'}
                </label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  autoComplete="new-password"
                  className="font-sans text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    តួនាទី (Role)
                  </label>
                  <Select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="text-xs"
                  >
                    <option value="admin">Super Admin</option>
                    <option value="principal">នាយកសាលា</option>
                    <option value="secretary">លេខាធិការ</option>
                    <option value="teacher">គ្រូបង្រៀន</option>
                    <option value="librarian">បណ្ណារក្ស</option>
                    <option value="class_monitor">ប្រធានថ្នាក់</option>
                  </Select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    សិទ្ធិបង្រៀន (Teaching)
                  </label>
                  <Select
                    value={isTeacher ? 'yes' : 'no'}
                    onChange={(e) => setIsTeacher(e.target.value === 'yes')}
                    className="text-xs"
                  >
                    <option value="yes">បាទ/ចាស (Teacher)</option>
                    <option value="no">ទេ (Non-teaching)</option>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                  className="text-xs"
                >
                  បោះបង់
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
                >
                  រក្សាទុក
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {userToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setUserToDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-red-600 mb-3">
              <div className="h-10 w-10 rounded-xl bg-red-100 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">បញ្ជាក់ការលុបគណនី</h3>
                <p className="text-xs text-slate-500">សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 mb-5 leading-relaxed">
              តើអ្នកប្រាកដជាចង់លុបគណនីឈ្មោះ{' '}
              <span className="font-bold text-slate-900">{userToDelete.name}</span> (@{userToDelete.username})
              ចេញពីប្រព័ន្ធមែនទេ?
            </p>

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setUserToDelete(null)}
                className="text-xs"
              >
                បោះបង់
              </Button>
              <Button
                size="sm"
                onClick={handleDelete}
                className="text-xs bg-red-600 hover:bg-red-700 text-white font-semibold"
              >
                លុបគណនីនេះ
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
