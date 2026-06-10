const {Adw, Gio, Gtk} = imports.gi;
const ExtensionUtils = imports.misc.extensionUtils;

function init() {
  Gtk.init(null);
  Adw.init();
}

function _createSwitch(title, key, settings) {
  const row = new Adw.ActionRow({title});
  const toggle = new Gtk.Switch({active: settings.get_boolean(key)});
  settings.bind(key, toggle, 'active', Gio.SettingsBindFlags.DEFAULT);
  row.add_suffix(toggle);
  row.activatable_widget = toggle;
  return row;
}

function _createCombo(title, key, options, settings) {
  const row = new Adw.ActionRow({title});
  const combo = new Gtk.ComboBoxText();

  options.forEach(option => {
    combo.append(option.value, option.label);
  });

  combo.active_id = settings.get_string(key);
  settings.bind(key, combo, 'active-id', Gio.SettingsBindFlags.DEFAULT);
  combo.set_hexpand(true);
  row.add_suffix(combo);
  row.activatable_widget = combo;
  return row;
}

function _createPriorityRow(settings) {
  const row = new Adw.ActionRow({
    title: 'Panel priority',
    subtitle: 'Choose the slot index within the selected top bar zone.',
  });

  const adjustment = new Gtk.Adjustment({lower: 0, upper: 10, step_increment: 1, page_increment: 1, value: settings.get_int('panel-priority')});
  const spin = new Gtk.SpinButton({adjustment, numeric: true});
  settings.bind('panel-priority', spin, 'value', Gio.SettingsBindFlags.DEFAULT);
  spin.set_width_chars(4);
  row.add_suffix(spin);
  row.activatable_widget = spin;
  return row;
}

function buildPrefsWidget() {
  const settings = ExtensionUtils.getSettings('org.gnome.shell.extensions.minimal-monitor');
  const page = new Adw.PreferencesPage({title: 'Minimal Monitor'});

  const activeSection = new Adw.PreferencesGroup({title: 'Telemetry visibility'});
  activeSection.add(_createSwitch('Show CPU', 'show-cpu', settings));
  activeSection.add(_createSwitch('Show RAM', 'show-ram', settings));
  activeSection.add(_createSwitch('Show Network', 'show-network', settings));

  const modeSection = new Adw.PreferencesGroup({title: 'Display mode'});
  const displayOptions = [
    {value: 'icon-value', label: 'Icon + Value'},
    {value: 'icon-only', label: 'Icon Only'},
    {value: 'value-only', label: 'Value Only'},
  ];

  modeSection.add(_createCombo('CPU display', 'cpu-display-mode', displayOptions, settings));
  modeSection.add(_createCombo('RAM display', 'ram-display-mode', displayOptions, settings));
  modeSection.add(_createCombo('Network display', 'network-display-mode', displayOptions, settings));

  const positionSection = new Adw.PreferencesGroup({title: 'Panel placement'});
  const positionOptions = [
    {value: 'left', label: 'Left'},
    {value: 'center', label: 'Center'},
    {value: 'right', label: 'Right'},
  ];

  positionSection.add(_createCombo('Position', 'panel-position', positionOptions, settings));
  positionSection.add(_createPriorityRow(settings));

  page.add(activeSection);
  page.add(modeSection);
  page.add(positionSection);
  page.show();

  const container = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 12, margin_top: 12, margin_bottom: 12, margin_start: 12, margin_end: 12});
  container.append(page);
  container.show();
  return container;
}
