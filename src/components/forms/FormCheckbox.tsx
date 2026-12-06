import type { ReactNode } from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

import { Checkbox } from './Checkbox';

interface FormCheckboxProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  children?: ReactNode;
  onDark?: boolean;
  testID?: string;
}

export function FormCheckbox<T extends FieldValues>({ control, name, ...rest }: FormCheckboxProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value }, fieldState: { error } }) => (
        <Checkbox checked={!!value} onChange={onChange} error={error?.message} {...rest} />
      )}
    />
  );
}
