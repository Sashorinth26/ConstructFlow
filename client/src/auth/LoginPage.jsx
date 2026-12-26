// Email and password. Owner: M1.
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@constructflow/shared/src/authSchemas.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation } from 'react-router';

import { Alert } from '../shared/ui/Alert.jsx';
import { FormField } from '../shared/ui/FormField.jsx';
import { showFieldErrors } from '../shared/ui/formErrors.js';
import { ErrorState, LoadingState } from '../shared/ui/states.jsx';
import { primaryButton } from '../shared/ui/styles.js';
import { AuthLayout } from './AuthLayout.jsx';
import { logIn } from './authApi.js';
import { ME, NOTICE, useCurrentUser, useNotice } from './useCurrentUser.js';

export function LoginPage() {
  const queryClient = useQueryClient();
  const { state } = useLocation();
  const notice = useNotice();
  const { data: user, isPending } = useCurrentUser();
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const login = useMutation({
    mutationFn: logIn,
    onSuccess: (result) => {
      queryClient.setQueryData(NOTICE, null);
      queryClient.setQueryData(ME, result.user);
    },
    onError: (error) => showFieldErrors(error, form.setError, ['email', 'password']),
  });

  if (isPending) return <LoadingState />;
  // Also reached right after a successful login.
  if (user) return <Navigate to={state?.from ?? '/'} replace />;

  const { errors } = form.formState;
  return (
    <AuthLayout>
      <h1 className="mb-4 text-xl font-bold">Log in</h1>
      <div className="mb-4 space-y-3 empty:hidden">
        {notice === 'sessionEnded' && !login.error && (
          <Alert tone="warning">Your session has ended. Log in again.</Alert>
        )}
        {notice === 'loggedOut' && !login.error && <Alert tone="positive">You are logged out.</Alert>}
        {login.error && <ErrorState error={login.error} />}
      </div>
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((input) => login.mutate(input))}
      >
        <FormField
          label="Email"
          type="email"
          autoComplete="username"
          autoFocus
          error={errors.email?.message}
          {...form.register('email')}
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...form.register('password')}
        />
        <button type="submit" className={`${primaryButton} w-full`} disabled={login.isPending}>
          {login.isPending ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <p className="mt-4 text-sm text-muted">
        Forgot your password? Ask the administrator for a temporary one.
      </p>
    </AuthLayout>
  );
}
