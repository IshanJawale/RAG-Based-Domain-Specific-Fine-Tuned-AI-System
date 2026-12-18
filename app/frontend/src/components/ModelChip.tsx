import * as Menu from '@radix-ui/react-dropdown-menu';
import { ChevronDown } from 'lucide-react';
import { useStatus } from '../api/queries';
import { effectiveSettings, useSettings } from '../stores/settings';
import { shortModel } from '../lib/models';

export function ModelChip() {
  const status = useStatus();
  const stored = useSettings();
  const model = effectiveSettings(stored, status.data).model;
  const models = status.data?.models ?? [];
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className="chip" aria-label={`Model: ${model}. Change model`} title={model}>
        <span className="chip__dot" aria-hidden="true" />
        {shortModel(model) || 'Model'}
        <ChevronDown size={14} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="menu" side="top" align="start" sideOffset={8}>
          <Menu.RadioGroup value={model} onValueChange={(m) => stored.set({ model: m })}>
            {models.map((m) => (
              <Menu.RadioItem key={m} value={m} className="menu__item menu__item--radio">
                <Menu.ItemIndicator className="menu__check">
                  <span className="chip__dot" aria-hidden="true" />
                </Menu.ItemIndicator>
                {m}
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
