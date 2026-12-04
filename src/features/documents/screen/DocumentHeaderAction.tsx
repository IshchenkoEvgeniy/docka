import type { ComponentProps } from 'react';
import { Button, Icon, type IconName } from '../../../ui';
import styles from './DocumentScreen.module.css';

interface DocumentHeaderActionProps extends Pick<
  ComponentProps<typeof Button>,
  'onClick' | 'pressed' | 'disabled' | 'title'
> {
  readonly label: string;
  readonly icon: IconName;
  readonly caption?: string | null;
}

export function DocumentHeaderAction({
  label,
  icon,
  caption = label,
  title = label,
  ...button
}: DocumentHeaderActionProps) {
  return (
    <Button
      variant="ghost"
      className={styles.headerAction}
      aria-label={label}
      title={title}
      {...button}
    >
      <Icon name={icon} size={18} />
      {caption !== null && <span>{caption}</span>}
    </Button>
  );
}
