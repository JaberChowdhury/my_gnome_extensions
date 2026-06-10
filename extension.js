const {St, Clutter, GLib, Gio} = imports.gi;
const Main = imports.ui.main;
const ExtensionUtils = imports.misc.extensionUtils;
const GTop = imports.gi.GTop;

const DISPLAY_MODES = {
  ICON_VALUE: 'icon-value',
  ICON_ONLY: 'icon-only',
  VALUE_ONLY: 'value-only',
};

const METRIC_ICONS = {
  cpu: 'cpu-symbolic',
  ram: 'computer-memory-symbolic',
  network: 'network-transmit-receive-symbolic',
};

const FORBIDDEN_INTERFACES = ['lo', 'tun', 'docker', 'veth', 'br-', 'virbr', 'vmnet', 'wlx'];

function formatSpeed(bytesPerSec) {
  if (bytesPerSec == null || isNaN(bytesPerSec))
    return '—';

  const units = ['B/s', 'KiB/s', 'MiB/s', 'GiB/s'];
  let value = bytesPerSec;
  let index = 0;

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }

  return `${value.toFixed(index ? 1 : 0)} ${units[index]}`;
}

function formatMemory(bytes) {
  if (bytes == null || isNaN(bytes))
    return '—';

  const mib = bytes / 1024 / 1024;
  return `${mib.toFixed(1)} MiB`;
}

class MinimalMonitorIndicator extends St.BoxLayout {
  constructor(settings) {
    super({
      style_class: 'panel-status-menu-box',
      vertical: false,
      x_expand: false,
      y_expand: false,
      y_align: Clutter.ActorAlign.CENTER,
      spacing: 8,
    });

    this._settings = settings;
    this._metricActors = {};
    this._timeoutId = 0;
    this._signalIds = [];
    this._netPrev = null;
    this._cpuPrev = null;
    this._networkInterface = this._detectNetworkInterface();

    GTop.glibtop_init();
    this._refreshMetricWidgets();
    this._bindSettings();
    this._startPolling();
  }

  _bindSettings() {
    const watchKeys = [
      'show-cpu',
      'show-ram',
      'show-network',
      'cpu-display-mode',
      'ram-display-mode',
      'network-display-mode',
    ];

    watchKeys.forEach(key => {
      this._signalIds.push(
        this._settings.connect(`changed::${key}`, () => this._refreshMetricWidgets())
      );
    });
  }

  _refreshMetricWidgets() {
    this.get_children().forEach(child => this.remove_child(child));
    this._metricActors = {};

    if (this._settings.get_boolean('show-cpu')) {
      this._appendMetric('cpu');
    }

    if (this._settings.get_boolean('show-ram')) {
      this._appendMetric('ram');
    }

    if (this._settings.get_boolean('show-network')) {
      this._appendMetric('network');
    }
  }

  _appendMetric(metricName) {
    const metricBox = new St.BoxLayout({
      style_class: 'minimal-monitor-metric',
      vertical: false,
      y_align: Clutter.ActorAlign.CENTER,
      spacing: 4,
    });

    const mode = this._settings.get_string(`${metricName}-display-mode`);
    const label = new St.Label({ text: '—', y_align: Clutter.ActorAlign.CENTER });
    let iconActor;

    if (metricName === 'network') {
      iconActor = new St.BoxLayout({ vertical: false, spacing: 2, y_align: Clutter.ActorAlign.CENTER });
      const uploadIcon = new St.Icon({ icon_name: 'arrow-up-symbolic', style_class: 'system-status-icon' });
      const downloadIcon = new St.Icon({ icon_name: 'arrow-down-symbolic', style_class: 'system-status-icon' });
      iconActor.add_child(uploadIcon);
      iconActor.add_child(downloadIcon);
    } else {
      iconActor = new St.Icon({ icon_name: METRIC_ICONS[metricName], style_class: 'system-status-icon', y_align: Clutter.ActorAlign.CENTER });
    }

    this._metricActors[metricName] = {
      box: metricBox,
      icon: iconActor,
      label,
      metricName,
    };

    if (mode !== 'value-only') {
      metricBox.add_child(iconActor);
    }

    if (mode !== 'icon-only') {
      metricBox.add_child(label);
    }

    this.add_child(metricBox);
  }

  _startPolling() {
    this._stopPolling();

    this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
      this._refreshMetrics();
      return true;
    });
  }

  _stopPolling() {
    if (this._timeoutId) {
      try {
        GLib.Source.remove(this._timeoutId);
      } catch (e) {
        log(`minimal-monitor: failed to remove timeout source: ${e}`);
      }
      this._timeoutId = 0;
    }
  }

  _refreshMetrics() {
    this._updateCpu();
    this._updateRam();
    this._updateNetwork();
  }

  _updateCpu() {
    const actor = this._metricActors.cpu;
    if (!actor) {
      return;
    }

    const cpu = new GTop.glibtop_cpu();
    GTop.glibtop_get_cpu(cpu);

    const percent = this._computeCpuLoad(cpu);
    actor.label.text = percent != null ? `${percent.toFixed(0)}%` : '—';
    actor.label.set_text(actor.label.text);
  }

  _computeCpuLoad(cpu) {
    if (!this._cpuPrev) {
      this._cpuPrev = { idle: cpu.idle, total: cpu.total };
      return null;
    }

    const deltaTotal = cpu.total - this._cpuPrev.total;
    const deltaIdle = cpu.idle - this._cpuPrev.idle;
    this._cpuPrev = { idle: cpu.idle, total: cpu.total };

    if (deltaTotal <= 0) {
      return null;
    }

    return Math.min(100, Math.max(0, (1 - deltaIdle / deltaTotal) * 100));
  }

  _updateRam() {
    const actor = this._metricActors.ram;
    if (!actor) {
      return;
    }

    const mem = new GTop.glibtop_mem();
    GTop.glibtop_get_mem(mem);

    const used = mem.used;
    const total = mem.total;
    const percent = total > 0 ? (used / total) * 100 : 0;
    actor.label.text = `${formatMemory(used)} (${percent.toFixed(0)}%)`;
    actor.label.set_text(actor.label.text);
  }

  _updateNetwork() {
    const actor = this._metricActors.network;
    if (!actor) {
      return;
    }

    const net = new GTop.glibtop_netload();
    try {
      GTop.glibtop_get_netload(net, this._networkInterface);
    } catch (e) {
      actor.label.text = '—';
      actor.label.set_text(actor.label.text);
      return;
    }

    const now = GLib.get_monotonic_time();
    let downloadSpeed = null;
    let uploadSpeed = null;

    if (this._netPrev) {
      const deltaSeconds = Math.max((now - this._netPrev.timestamp) / 1000000, 0.001);
      const deltaIn = Math.max(net.bytes_in - this._netPrev.bytes_in, 0);
      const deltaOut = Math.max(net.bytes_out - this._netPrev.bytes_out, 0);

      downloadSpeed = deltaIn / deltaSeconds;
      uploadSpeed = deltaOut / deltaSeconds;
    }

    this._netPrev = {
      bytes_in: net.bytes_in,
      bytes_out: net.bytes_out,
      timestamp: now,
    };

    if (downloadSpeed == null || uploadSpeed == null) {
      actor.label.text = '↑ — ↓ —';
    } else {
      actor.label.text = `↑ ${formatSpeed(uploadSpeed)} ↓ ${formatSpeed(downloadSpeed)}`;
    }

    actor.label.set_text(actor.label.text);
  }

  _detectNetworkInterface() {
    try {
      const dir = GLib.Dir.open('/sys/class/net', 0);
      let name;
      let candidate = null;

      while ((name = dir.read_name()) !== null) {
        if (name === '.' || name === '..') {
          continue;
        }

        if (FORBIDDEN_INTERFACES.some(prefix => name === prefix || name.startsWith(prefix))) {
          continue;
        }

        if (!candidate) {
          candidate = name;
        }
      }

      dir.close();
      return candidate || 'lo';
    } catch (e) {
      return 'lo';
    }
  }

  _destroy() {
    this._stopPolling();

    this._signalIds.forEach(id => {
      try {
        this._settings.disconnect(id);
      } catch (e) {
        log(`minimal-monitor: failed to disconnect signal: ${e}`);
      }
    });

    this._signalIds = [];
    this._metricActors = null;
    this._settings = null;
    this._netPrev = null;
    this._cpuPrev = null;
  }
}

export default class Extension {
  constructor(metadata) {
    this._metadata = metadata;
    this._indicator = null;
    this._settings = null;
    this._settingsSignals = [];
  }

  enable() {
    this._settings = ExtensionUtils.getSettings('org.gnome.shell.extensions.minimal-monitor');
    this._indicator = new MinimalMonitorIndicator(this._settings);

    this._settingsSignals.push(
      this._settings.connect('changed::panel-position', () => this._reposition())
    );
    this._settingsSignals.push(
      this._settings.connect('changed::panel-priority', () => this._reposition())
    );

    this._insertIndicator();
  }

  _insertIndicator() {
    const position = this._settings.get_string('panel-position');
    const index = this._settings.get_int('panel-priority');

    if (Main.panel.statusArea[this._metadata.uuid]) {
      Main.panel.statusArea[this._metadata.uuid].destroy();
    }

    Main.panel.addToStatusArea(this._metadata.uuid, this._indicator, index, position);
  }

  _reposition() {
    if (!this._indicator) {
      return;
    }

    const position = this._settings.get_string('panel-position');
    const index = this._settings.get_int('panel-priority');
    const parent = this._indicator.get_parent();

    if (parent) {
      parent.remove_child(this._indicator);
    }

    Main.panel.addToStatusArea(this._metadata.uuid, this._indicator, index, position);
  }

  disable() {
    if (Main.panel.statusArea[this._metadata.uuid]) {
      Main.panel.statusArea[this._metadata.uuid].destroy();
    }

    if (this._indicator) {
      this._indicator._destroy();
      try {
        this._indicator.destroy();
      } catch (e) {
        log(`minimal-monitor: destroy failure ${e}`);
      }
      this._indicator = null;
    }

    this._settingsSignals.forEach(id => {
      try {
        this._settings.disconnect(id);
      } catch (e) {
        log(`minimal-monitor: failed to disconnect settings signal: ${e}`);
      }
    });

    this._settingsSignals = [];
    this._settings = null;
  }
}
