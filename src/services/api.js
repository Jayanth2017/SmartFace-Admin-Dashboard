import axios from 'axios'

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')
const TOKEN_KEY = 'smartface_admin_token'

if (!API_BASE_URL) {
  console.error('SmartFace Admin configuration error: VITE_API_URL is not set.')
}

export const api = axios.create({ baseURL: API_BASE_URL, timeout: 15000, headers: { 'Content-Type': 'application/json' } })

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use((response) => response, (error) => {
  if (error.response?.status === 401 && !error.config?.url?.endsWith('/auth/login')) {
    sessionStorage.removeItem(TOKEN_KEY)
    window.dispatchEvent(new Event('smartface:auth-expired'))
  }
  return Promise.reject(error)
})

export const tokenStorage = {
  key: TOKEN_KEY,
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
}

export const authApi = {
  login: async (email, password) => (await api.post('/auth/login', { email, password })).data,
  me: async () => (await api.get('/auth/me')).data,
}

export const employeesApi = {
  list: async (params) => (await api.get('/employees', { params })).data.data,
  get: async (id) => (await api.get(`/employees/${id}`)).data.data.employee,
  create: async (employee) => (await api.post('/employees', employee)).data.data,
  setPassword: async (id, initial_password) => (await api.post(`/employees/${id}/password`, initial_password ? { initial_password } : {})).data.data,
  update: async (id, employee) => (await api.put(`/employees/${id}`, employee)).data.data.employee,
  changeEmploymentType: async (id, payload) => (await api.patch(`/employees/${id}/employment-type`, payload)).data.data,
  employmentTypeHistory: async (id) => (await api.get(`/employees/${id}/employment-type-history`)).data.data.history,
  setStatus: async (id, employment_status) => (await api.patch(`/employees/${id}/status`, { employment_status })).data.data.employee,
  resetFaceEnrollment: async (id) => (await api.post(`/employees/${id}/face-enrollment/reset`)).data.data,
  setAdminOffices: async (id, office_ids) => (await api.put(`/employees/${id}/offices`, { office_ids })).data.data,
  remove: async (id) => (await api.delete(`/employees/${id}`)).data.data,
}

export const attendanceApi = {
  list: async (params) => (await api.get('/attendance', { params })).data.data,
  summary: async (params) => (await api.get('/attendance/summary', { params })).data.data,
  photo: async (recordId, type, config = {}) => (await api.get(
    `/attendance/${encodeURIComponent(recordId)}/photo`,
    {
      ...config,
      params: { type: String(type || '').trim().toUpperCase() },
      responseType: 'blob',
    },
  )).data,
  policy: async (office_id) => (await api.get('/attendance/policy', { params: office_id ? { office_id } : {} })).data.data,
  updatePolicy: async (data) => (await api.put('/attendance/policy', data)).data.data,
  employeeReport: async (employeeId, params) => (await api.get(`/attendance/reports/employee/${employeeId}`, { params })).data.data,
  employeesReport: async (params) => (await api.get('/attendance/reports/employees', { params })).data.data,
  exportReport: async (params) => (await api.get('/attendance/reports/export', { params, responseType: 'blob' })).data,
  correctionHistory: async (params) => (await api.get('/attendance/corrections/history', { params })).data.data.history,
  forceCheckout: async (payload) => (await api.post('/attendance/corrections/force-checkout', payload)).data.data,
  markHalfDay: async (payload) => (await api.post('/attendance/corrections/mark-half-day', payload)).data.data,
  markAbsent: async (payload) => (await api.post('/attendance/corrections/mark-absent', payload)).data.data,
  correctAttendance: async (payload) => (await api.post('/attendance/corrections/correct', payload)).data.data,
}

export const liveTrackingApi = {
  list: async (params = {}) => (await api.get('/live-tracking', { params })).data.data,
  dates: async (employeeId, params = {}) => (await api.get(`/live-tracking/${employeeId}/dates`, { params })).data.data,
  sessions: async (employeeId, params = {}) => (await api.get(`/live-tracking/${employeeId}/sessions`, { params })).data.data,
  history: async (employeeId, params = {}) => (await api.get(`/live-tracking/${employeeId}/history`, { params })).data.data,
}

export const officesApi = {
  list: async (params = {}) => (await api.get('/offices', { params })).data.data.offices,
  listActive: async () => (await api.get('/offices', { params: { status: 'ACTIVE' } })).data.data.offices,
  get: async (id) => (await api.get(`/offices/${id}`)).data.data.office,
  create: async (office) => (await api.post('/offices', office)).data.data.office,
  update: async (id, office) => (await api.put(`/offices/${id}`, office)).data.data.office,
  setStatus: async (id, status) => (await api.patch(`/offices/${id}/status`, { status })).data.data.office,
  remove: async (id) => (await api.delete(`/offices/${id}`)).data.data,
  geocode: async (q) => (await api.get('/offices/geocode', { params: { q } })).data.data.results,
}

export const shiftsApi = {
  list: async (params = {}) => (await api.get('/shifts', { params })).data.data.schedules,
  employees: async (office_id, designation) => (await api.get('/shifts/employees', { params: { office_id, designation } })).data.data.employees,
  designations: async (office_id) => (await api.get('/shifts/designations', { params: { office_id } })).data.data.designations,
  create: async (data) => (await api.post('/shifts', data)).data.data,
  update: async (id, data) => (await api.put(`/shifts/${id}`, data)).data.data,
  setActive: async (id, active) => (await api.patch(`/shifts/${id}/status`, { active })).data.data,
}

export const weeklyHolidayApi = {
  offices: async () => (await api.get('/weekly-holidays/offices')).data.data.offices,
  list: async (params = {}) => (await api.get('/weekly-holidays', { params })).data.data,
  settings: async (office_id) => (await api.get('/weekly-holidays/settings', { params: { office_id } })).data.data,
  updateSettings: async (data) => (await api.put('/weekly-holidays/settings', data)).data.data,
  review: async (employee_id, week_start_date, decision) => (await api.patch(`/weekly-holidays/${employee_id}/${week_start_date}/review`, { decision })).data.data,
  override: async (employee_id, week_start_date, data) => (await api.put(`/weekly-holidays/${employee_id}/${week_start_date}/override`, data)).data.data,
}

export const companyHolidayApi = {
  offices: async () => (await api.get('/company-holidays/offices')).data.data.offices,
  list: async (params) => (await api.get('/company-holidays', { params })).data.data.holidays,
  create: async (data) => (await api.post('/company-holidays', data)).data.data,
  update: async (id, data) => (await api.put(`/company-holidays/${id}`, data)).data.data,
  cancel: async (id) => (await api.delete(`/company-holidays/${id}`)).data.data,
}

export const compOffApi = {
  balances: async (params = {}) => (await api.get('/comp-off/balances', { params })).data.data,
  requests: async (params = {}) => (await api.get('/comp-off/requests', { params })).data.data,
  transactions: async (params = {}) => (await api.get('/comp-off/transactions', { params })).data.data,
  decide: async (request_group, decision) => (await api.patch(`/comp-off/requests/${request_group}`, { decision })).data.data,
  adjust: async (employee_id, days, reason) => (await api.post('/comp-off/adjustments', { employee_id, days, reason })).data.data,
}

export const leaveApi = {
  list: async (params = {}) => (await api.get('/leave-management/requests', { params })).data.data.requests,
  employeeBalance: async (employeeId, month) => (await api.get(`/leave-management/employees/${employeeId}/balance`, { params: month ? { month } : {} })).data.data,
  review: async (id, decision, review_remarks) => (await api.patch(`/leave-management/requests/${id}/review`, {
    decision,
    ...(review_remarks !== undefined ? { review_remarks } : {}),
  })).data.data.request,
}

export const notificationsApi = {
  summary: async () => (await api.get('/notifications/summary')).data.data,
  list: async (params = {}) => (await api.get('/notifications', { params })).data.data,
  markRead: async (id) => (await api.patch(`/notifications/${id}/read`)).data.data,
  markAllRead: async () => (await api.patch('/notifications/read-all')).data.data,
}

export function getApiErrorMessage(error) {
  const response = error.response?.data
  if (response?.errors?.length) return response.errors.join(' ')
  if (response?.message) return response.message
  if (error.code === 'ECONNABORTED') return 'The server took too long to respond. Please try again.'
  if (!error.response) return 'Unable to connect to the SmartFace backend. Check that the API server is running.'
  return 'The request could not be completed.'
}
