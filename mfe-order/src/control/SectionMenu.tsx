import { List, ListItemButton, ListItemText, MenuItem, Paper, TextField, Typography } from '@mui/material';

/**
 * The screen list of an admin area (Order Management, Returns & Refunds): a side menu on wide screens, and a dropdown
 * on phones so the chosen screen shows first instead of after a long list.
 */
export default function SectionMenu<T extends string>({ title, items, selected, onSelect }: {
  title: string;
  items: { id: T; label: string }[];
  selected: T | null;
  onSelect: (id: T) => void;
}) {
  return (
    <>
      <TextField select fullWidth size="small" label={title} value={selected ?? ''}
        onChange={(event) => onSelect(event.target.value as T)} sx={{ display: { xs: 'flex', md: 'none' } }}>
        {items.map((item) => <MenuItem key={item.id} value={item.id}>{item.label}</MenuItem>)}
      </TextField>
      <Paper component="nav" aria-label={title} variant="outlined" sx={{ display: { xs: 'none', md: 'block' }, minWidth: 250, alignSelf: 'flex-start' }}>
        <Typography variant="overline" sx={{ px: 2, pt: 1, display: 'block' }}>{title}</Typography>
        <List dense>{items.map((item) => (
          <ListItemButton key={item.id} selected={item.id === selected} onClick={() => onSelect(item.id)}>
            <ListItemText primary={item.label} />
          </ListItemButton>
        ))}</List>
      </Paper>
    </>
  );
}
