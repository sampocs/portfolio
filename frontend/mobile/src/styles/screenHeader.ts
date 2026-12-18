import { theme } from './theme';
import { createStyles } from './utils';

/**
 * The page title row every tab shares: a large left-aligned title, with room on the right for round buttons. Its
 * height is set by the 40 pt buttons, so tabs without buttons keep their title in the same place.
 */
export const screenHeaderStyles = createStyles({
  header: {
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.xs,
    minHeight: 40 + theme.spacing.xs * 2,
    backgroundColor: theme.colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerText: {
    color: theme.colors.foreground,
    fontSize: 28,
    fontWeight: theme.typography.weights.bold,
    fontFamily: theme.typography.fontFamily,
    letterSpacing: -0.4,
  },
});
