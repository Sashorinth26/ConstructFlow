// Replace the temporary password, or change your own. Owner: M1.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  changePasswordSchema,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '@constructflow/shared/src/authSchemas.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useOutletContext } from 'react-router';
import { z } from 'zod';

import { FormField } from '../shared/ui/FormField.jsx';
import { showFieldErrors } from '../shared/ui/formErrors.js';
import { ErrorState } from '../shared/ui/states.jsx';
import { primaryButton, secondaryButton } from '../shared/ui/styles.js';
import { AuthLayout } from './AuthLayout.jsx';
import { changePassword } from './authApi.js';
import { ME, useLogout } from './useCurrentUser.js';

const { currentPassword, newPassword } = changePasswordSchema.shape;

// Checked here for quick help. The server checks again, and more (common passwords).
const formSchema = z
  .object({
    currentPassword,
    newPassword: newPassword
      .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
      .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters.`),
    repeat: z.string(),
  })
  .refine((input) => input.newPassword === input.repeat, {
    path: ['repeat'],
    message: 'The two new passwords are not the same.',
  });

export function ChangePasswordPage() {
  const user = useOutletContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const logout = useLogout();
  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { currentPassword: '', newPassword: '', repeat: '' },
  });
  const change = useMutation({
    mutationFn: changePassword,
    onSuccess: async () => {
      // All old sessions ended on the server, and this browser got a new one.
      queryClient.setQueryData(ME, { ...user, mustChangePassword: false });
      await navigate('/', { replace: true, state: { passwordChanged: true } });
    },
    onError: (error) =>
      showFieldErrors(error, form.setError, ['currentPassword', 'newPassword']),
  });

  const { errors } = form.formState;
  const temporary = user.mustChangePassword;
  return (
    <AuthLayout>
      <h1 className="mb-1 text-xl font-bold">
        {temporary ? 'Change your temporary password' : 'Change password'}
      </h1>
      <p className="mb-4 text-sm text-muted">
        {temporary
          ? 'Choose your own password before you continue.'
          : 'Your other devices will be logged out.'}
      </p>
      <div className="mb-4 space-y-3 empty:hidden">
        {change.error && !change.error.fieldErrors.length && <ErrorState error={change.error} />}
        {logout.error && <ErrorState error={logout.error} />}
      </div>
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((input) =>
          change.mutate({
            currentPassword: input.currentPassword,
            newPassword: input.newPassword,
          }),
        )}
      >
        <FormField
          label={temporary ? 'Temporary password' : 'Current password'}
          type="password"
          autoComplete="current-password"
          autoFocus
          error={errors.currentPassword?.message}
          {...form.register('currentPassword')}
        />
        <FormField
          label="New password"
          type="password"
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN_LENGTH} characters. Not a common password, not your name or email.`}
          error={errors.newPassword?.message}
          {...form.register('newPassword')}
        />
        <FormField
          label="New password again"
          type="password"
          autoComplete="new-password"
          error={errors.repeat?.message}
          {...form.register('repeat')}
        />
        <button type="submit" className={`${primaryButton} w-full`} disabled={change.isPending}>
          {change.isPending ? 'Saving…' : 'Save new password'}
        </button>
      </form>
      <div className="mt-3 flex flex-col gap-2">
        {!temporary && (
          <Link to="/profile" className={secondaryButton}>
            Cancel
          </Link>
        )}
        <button
          type="button"
          className={secondaryButton}
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
        >
          Log out
        </button>
      </div>
    </AuthLayout>
  );
}
