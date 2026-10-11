# Filter by sender for Thunderbird

You need this plugin if you want to answer this questions with a single click:

- How many more emails do you have from that sender?
- I want to delete all other mails from that newsletter?

A simple yet powerful Thunderbird extension that lets you instantly filter all emails from the same sender with a single keyboard shortcut or right-click.

## Why This Extension?

Ever needed to quickly see all emails from a specific sender? Instead of manually copying email addresses and pasting them into search filters, this extension does it all with one action:

- Press `Ctrl+Shift+Q` (customizable)
- Or right-click and select "Find all emails from this sender"

Perfect for:

- 📧 Finding all correspondence with a specific contact
- 📧 Fast clean up the inbox from newsletters and other unwanted emails from the same sender
- 🔍 Tracking email threads from the same sender
- 🗂️ Quick email organization and review
- ⚡ Power users who value keyboard shortcuts

## Features

- **⌨️ Keyboard Shortcut**: Press `Ctrl+Shift+Q` (Control key on Mac as well) to instantly filter by sender
- **🖱️ Context Menu**: Right-click any email to filter all messages from that sender
- **📊 Sender Statistics**: Press `Ctrl+Shift+W` to see a table of senders with most emails
- **🗑️ Bulk Delete**: Delete all emails from a sender directly from the statistics table
- **📧 Email Preview**: Expand any sender to see email subjects and preview text for verification
- **🔄 Live Updates**: The statistics table refreshes automatically when mail arrives, is moved or deleted
- **🚀 Quick Filter Integration**: Uses Thunderbird's built-in Quick Filter for instant results
- **🎯 Smart Detection**: Works whether you're viewing an email or selecting from the list
- **⚙️ Customizable**: Change the keyboard shortcuts to your preference
- **🔒 Privacy-Focused**: No data collection, no external connections, minimal permissions

## Requirements

- Mozilla Thunderbird 128 or newer (128 ESR, 140 ESR, 153 ESR and the monthly release channel)
- Works on Windows, macOS, and Linux

The extension uses Manifest V3, which Thunderbird officially supports since version 128. Older Thunderbird versions (115 and below) are no longer supported.

## Installation

### From Thunderbird Add-ons (Recommended)

Install directly from [addons.thunderbird.net](https://addons.thunderbird.net/thunderbird/addon/filter-by-sender/), or in Thunderbird: **Menu (≡)** → **Add-ons and Themes** → search for "Filter by sender".

### Manual Installation

#### Quick Install (Pre-built)

1. Download the latest `.xpi` file from the [Releases](https://github.com/golfomania/Plugin_Thunderbird_FilterBySender/releases) page
2. In Thunderbird: **Menu (≡)** → **Add-ons and Themes**
3. Click the gear icon (⚙) → **Install Add-on From File...**
4. Select the downloaded `.xpi` file
5. Click **Add** when prompted

#### Build from Source

```bash
# Clone the repository
git clone https://github.com/golfomania/Plugin_Thunderbird_FilterBySender.git
cd Plugin_Thunderbird_FilterBySender

# Generate icons (requires Python 3 with Pillow)
pip3 install Pillow
python3 generate_icons.py

# Build the extension
chmod +x build.sh
./build.sh

# Install the generated filter-by-sender.xpi in Thunderbird
```

## Usage

### Method 1: Keyboard Shortcut (Fastest!)

1. Select any email in your message list or open an email
2. Press **`Ctrl+Shift+Q`** (on Mac: **`Control+Shift+Q`**, not Cmd)
3. The quick filter instantly shows all emails from that sender

### Method 2: Right-Click Context Menu

1. Right-click on any email in your message list
2. Select **"Find all emails from this sender"** to filter by that sender
3. Or select **"Open sender statistics table"** to see all senders
4. All emails from that sender are displayed (when filtering)

### Method 3: Sender Statistics Table

1. Press **`Ctrl+Shift+W`** (on Mac: **`Control+Shift+W`**)
2. A tab opens showing the senders with the most emails in your inboxes (if the tab is already open, it is focused instead)
3. Click any row to filter by that sender
4. Use the delete button to move all emails from a sender to the Trash
5. Use the preview button to expand and see email subjects and preview text
6. **Auto-refresh**: Statistics update automatically when mail arrives, is moved or deleted (plus a safety refresh every 30 seconds)
7. **Manual refresh**: Click the "Refresh" button to update immediately
8. Load more entries with the "Load More" button

### Customizing the Keyboard Shortcuts

1. Go to **Add-ons and Themes** → **⚙ Gear Menu** → **Manage Extension Shortcuts**
2. Find "Filter by sender"
3. Click on the shortcut and set your preferred key combination

## Development

### Project Structure

```
Plugin_Thunderbird_FilterBySender/
├── manifest.json          # Extension manifest (Manifest V3)
├── background.js          # Background script (event page) for filtering, statistics and deletion
├── sender-stats.html      # Sender statistics page
├── sender-stats.js        # Statistics page JavaScript
├── generate_icons.py      # Icon generation script
├── build.sh              # Build script for creating XPI
├── icon-*.png            # Extension icons (generated)
└── README.md            # This file
```

### Building for Development

#### Temporary Installation (for testing)

1. Open Thunderbird
2. Navigate to **Menu** → **Add-ons and Themes**
3. Click gear icon (⚙) → **Debug Add-ons**
4. Click **This Thunderbird**
5. Click **Load Temporary Add-on...**
6. Select the `manifest.json` file from your local copy
7. The extension loads until Thunderbird restarts

#### Creating a Permanent Install Package

```bash
# Run the build script
./build.sh

# Or manually create the XPI
zip -r filter-by-sender.xpi manifest.json background.js sender-stats.html sender-stats.js icon-*.png
```

### Permissions

This extension uses minimal permissions following the principle of least privilege:

- `messagesRead`: Read message metadata to get sender information and message previews
- `accountsRead`: Access account information to find the inbox folders
- `menus`: Create the right-click context menu option
- `messagesDelete`: Move emails to the Trash from the sender statistics table

No data is collected, stored, or transmitted outside of Thunderbird.

## Troubleshooting

### Extension Not Working?

1. **Check Thunderbird version**: Must be 128 or newer

   - Help → About Thunderbird

2. **Check Browser Console for errors**:

   - Menu → Developer Tools → Error Console
   - Look for messages from "Filter by sender"

3. **Verify the extension is enabled**:
   - Add-ons and Themes → Ensure toggle is ON

### Keyboard Shortcut Not Working?

- The shortcut might conflict with another extension or system shortcut
- Try customizing it through **Manage Extension Shortcuts**
- Ensure an email is selected or displayed when using the shortcut

### Context Menu Not Appearing?

- Right-click on an email in the message list (not in the reading pane)
- Restart Thunderbird after installation
- Check for conflicts with other extensions

### Filter Not Working?

- Ensure Thunderbird's Quick Filter bar is visible
- The extension populates the Quick Filter - check if it's being applied
- Try clearing any existing filters first

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## Privacy Policy

This extension:

- ✅ Does NOT collect any personal data
- ✅ Does NOT transmit any data outside Thunderbird
- ✅ Does NOT store any user information
- ✅ Works completely offline
- ✅ Open source for transparency

## Version History

- **v2.0.0** (Current): Migrated to Manifest V3 (Thunderbird 128+). Statistics refresh automatically on mail changes instead of polling every 5 seconds, faster preview and delete via message queries, real preview text from the message body, the statistics tab is reused instead of opened twice, inline error messages instead of alert dialogs, the `tabs` permission is no longer needed, and several bug fixes (case-insensitive sender grouping, error handling)
- **v1.3.1**: Added "Don't show again in this session" checkbox to delete confirmation dialog
- **v1.3.0**: Added email preview accordion to sender statistics table
- **v1.2.1**: Added auto-refresh functionality for sender statistics (5s interval, 24h time format)
- **v1.2.0**: Added sender statistics table with bulk delete functionality
- **v1.1.3**: Extended compatibility to Thunderbird 140.x ESR
- **v1.1.2**: Extended compatibility to Thunderbird 128.x
- **v1.1.1**: Fixed AMO validation error (strict_max_version format)
- **v1.1.0**: Added keyboard shortcut support (Ctrl+Shift+Q)
- **v1.0.0**: Initial release with context menu filtering

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

For issues, feature requests, or questions:

- Open an issue on [GitHub](https://github.com/golfomania/Plugin_Thunderbird_FilterBySender/issues)
- Check existing issues for solutions

## Author

Created by Martin Loeffler

---

## Repository Name

The repository is named "Plugin_Thunderbird_FilterBySender" to match the extension name "Filter by sender".
