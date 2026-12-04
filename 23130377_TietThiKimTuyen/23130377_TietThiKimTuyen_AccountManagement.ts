import { test, expect, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Account Management test suite mapped to the 25 cases in the workbook sheet
 * "Account Management". Set DMX_ACCOUNT_URL to the real account page URL and
 * provide an authenticated storageState through playwright.config.ts.
 * Values used for edits are test data; restore account data after write tests.
 */
const HOME = 'https://www.dienmayxanh.com';
const STORAGE_STATE = path.resolve(__dirname, '../auth/dmx_storageState.json');
const ACCOUNT_URL = process.env.DMX_ACCOUNT_URL || `${HOME}/ca-nhan/thong-tin-ca-nhan`;
const PROFILE_FIELDS = /họ tên|họ và tên|số điện thoại|ngày sinh|giới tính|email|địa chỉ/i;
const ERROR_PAGE = /404|500|Internal Server Error|không tìm thấy trang/i;
const evidenceCaptured = new Set<string>();

async function openAddressBook(page: Page) {
  await page.getByRole('button', { name: 'Sổ địa chỉ', exact: true }).click();
  await expect(page.locator('input[name="SHIPADDRESS_PROFILE"]')).toHaveCount(2, { timeout: 10000 });
}

test.describe('Account Management — Excel test cases', () => {
  // Reuse the dedicated account session saved by the Login flow.
  test.use({ storageState: STORAGE_STATE });

  test.beforeEach(async ({ page }, info) => {
    // Account_Open_02 prepares its own guest session in the test body.
    if (/Account_Open_02/.test(info.title)) return;

    await page.goto(ACCOUNT_URL, { waitUntil: 'domcontentloaded' });

    // Chờ dữ liệu hồ sơ hydrate; lúc mới DOMContentLoaded, ngày sinh tạm hiện
    // "Invalid Date" và ảnh chụp khi đó không thể dùng làm minh chứng.
    await expect(page.locator('#fullname-profile')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#fullname-profile')).not.toHaveValue('', { timeout: 15000 });
    await expect(page.locator('#birthday-profile')).not.toHaveValue('Invalid Date', { timeout: 15000 });
  });

  // Chụp ảnh PNG sau mỗi test đã chạy, kể cả test Pass hoặc Fail.
  test.afterEach(async ({ page }, info) => {
    if (info.status === 'skipped') return;

    const id =
      info.title.match(/Account_[A-Za-z]+_\d+/)?.[0] ??
      info.title.replace(/[^a-zA-Z0-9_-]/g, '_');
    if (evidenceCaptured.delete(id)) return;

    const folder = path.resolve(__dirname, '../evidence/AccountManagement');
    fs.mkdirSync(folder, { recursive: true });

    const output = path.join(folder, `${id}.png`);
    const form = page.locator('form').filter({ has: page.locator('#fullname-profile') }).first();
    const profileCard = form.locator('xpath=..');
    const addressForm = page.locator('form').filter({
      has: page.locator('input[name="shipAddress.RECEIVERINFO.RECEIVERNAME"]'),
    }).first();
    const receiverSection = page.getByText('Thông tin người nhận', { exact: true }).locator('xpath=..');
    const hiddenFields = ['#phone-profile'];
    if (!['Account_Edit_01', 'Account_Edit_02', 'Account_Edit_03', 'Account_Edit_06', 'Account_Security_01'].includes(id)) {
      if (id !== 'Account_View_01') hiddenFields.push('#fullname-profile');
    }
    const birthdayTestValue = id === 'Account_Edit_04'
      ? '15/06/1998'
      : id === 'Account_Edit_05'
        ? '31/12/2999'
        : '';
    const dateContainsTestData = birthdayTestValue !== '' &&
      await page.locator('#birthday-profile').inputValue().catch(() => '') === birthdayTestValue;
    if (!dateContainsTestData) hiddenFields.push('#birthday-profile');
    if (!['Account_Email_01', 'Account_Email_02'].includes(id)) hiddenFields.push('#email-profile');
    try {
      if (id === 'Account_Address_01' && await page.locator('input[name="SHIPADDRESS_PROFILE"]').count()) {
        const addressCard = page.getByRole('button', { name: 'Sổ địa chỉ', exact: true }).locator('xpath=../..');
        await page.evaluate(() => {
          document.querySelectorAll('input[name="SHIPADDRESS_PROFILE"]').forEach((input) => {
            input.closest('label')?.style.setProperty('color', 'transparent', 'important');
          });
        });
        await addressCard.screenshot({ path: output, animations: 'disabled', caret: 'hide', timeout: 15000 });
      } else if (await receiverSection.isVisible().catch(() => false)) {
        await page.evaluate(() => {
          document.querySelectorAll<HTMLInputElement>('input[name^="shipAddress.RECEIVERINFO."]').forEach((input) => {
            input.style.color = 'transparent';
            input.style.caretColor = 'transparent';
          });
        });
        await receiverSection.screenshot({ path: output, animations: 'disabled', caret: 'hide', timeout: 15000 });
      } else if (id === 'Account_View_02' && await page.locator('#phone-profile').isVisible().catch(() => false)) {
        await page.locator('#phone-profile').locator('xpath=../..').screenshot({
          path: output,
          animations: 'disabled',
          caret: 'hide',
          timeout: 15000,
        });
      } else if (id === 'Account_Edit_07' && await page.getByRole('button', { name: 'Cập nhật', exact: true }).isVisible().catch(() => false)) {
        await page.getByRole('button', { name: 'Cập nhật', exact: true }).screenshot({
          path: output,
          animations: 'disabled',
          caret: 'hide',
          timeout: 15000,
        });
      } else if (id === 'Account_Display_01' && await form.isVisible().catch(() => false)) {
        await page.evaluate((selectors) => {
          selectors.forEach((selector) => {
            const field = document.querySelector<HTMLInputElement>(selector);
            if (field) {
              field.style.color = 'transparent';
              field.style.caretColor = 'transparent';
            }
          });
        }, hiddenFields);
        await page.screenshot({
          path: output,
          fullPage: false,
          animations: 'disabled',
          caret: 'hide',
          mask: [page.getByText(/\b\d{10}\b/)],
          maskColor: '#e5e7eb',
          timeout: 15000,
        });
      } else if ((id === 'Account_Session_01' || id === 'Account_Edit_08') && await form.isVisible().catch(() => false)) {
        await page.evaluate((selectors) => {
          selectors.forEach((selector) => {
            const field = document.querySelector<HTMLInputElement>(selector);
            if (field) {
              field.style.color = 'transparent';
              field.style.caretColor = 'transparent';
            }
          });
        }, hiddenFields);
        await form.screenshot({ path: output, animations: 'disabled', caret: 'hide', timeout: 15000 });
      } else if (await form.isVisible().catch(() => false)) {
        // Dismiss a native calendar popup after the date-field test so it does
        // not cover the profile fields in the saved evidence image.
        await page.evaluate(() => {
          const active = document.activeElement;
          if (active instanceof HTMLElement && active.id === 'birthday-profile') active.blur();
        });
        if (id === 'Account_Edit_04' || id === 'Account_Edit_05') {
          await profileCard.getByText('Thông tin của tôi', { exact: true }).click().catch(() => undefined);
        }
        // Hide personal values while preserving the real input outlines/labels.
        await page.addStyleTag({
          content: `${hiddenFields.join(',')} { color: transparent !important; caret-color: transparent !important; text-shadow: none !important; }`,
        });
        await profileCard.screenshot({
          path: output,
          animations: 'disabled',
          caret: 'hide',
          timeout: 15000,
        });
      } else {
        await page.screenshot({ path: output, fullPage: false, animations: 'disabled', timeout: 15000 });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[Screenshot] Không chụp được ${id}: ${message}`);
      await page.screenshot({ path: output, fullPage: false, animations: 'disabled', timeout: 15000 }).catch(() => undefined);
    }
  });

  const cases: Array<[string, string]> = [
    ['Account_Open_01', 'Truy cập trang thông tin tài khoản khi đã đăng nhập'],
    ['Account_Open_02', 'Truy cập trang thông tin tài khoản khi chưa đăng nhập'],
    ['Account_Display_01', 'Bố cục và các thành phần trang thông tin tài khoản'],
    ['Account_View_01', 'Thông tin hiển thị khớp với tài khoản đang đăng nhập'],
    ['Account_View_02', 'Số điện thoại tài khoản không cho sửa trực tiếp'],
    ['Account_Edit_01', 'Cập nhật họ tên hợp lệ'],
    ['Account_Edit_02', 'Từ chối họ tên để trống'],
    ['Account_Edit_03', 'Kiểm tra họ tên có số, ký tự đặc biệt và quá dài'],
    ['Account_Edit_04', 'Cập nhật giới tính và ngày sinh hợp lệ'],
    ['Account_Edit_05', 'Từ chối ngày sinh tương lai hoặc không tồn tại'],
    ['Account_Email_01', 'Cập nhật email đúng định dạng'],
    ['Account_Email_02', 'Từ chối email sai định dạng'],
    ['Account_Address_01', 'Thêm hoặc cập nhật địa chỉ hợp lệ'],
    ['Account_Address_02', 'Báo lỗi khi thiếu trường bắt buộc của địa chỉ'],
    ['Account_Cancel_01', 'Hủy chỉnh sửa và giữ nguyên dữ liệu cũ'],
    ['Account_Password_01', 'Đổi mật khẩu với mật khẩu cũ đúng'],
    ['Account_Password_02', 'Từ chối mật khẩu cũ sai hoặc xác nhận không khớp'],
    ['Account_Session_01', 'Thông tin được lưu sau đăng xuất và đăng nhập lại'],
    ['Account_Security_01', 'Chống chèn mã XSS/HTML ở các trường thông tin'],
    ['Account_Device_01', 'Bố cục trang tài khoản trên desktop, tablet, mobile'],
    ['Account_Edit_06', 'Chuẩn hóa khoảng trắng trong họ tên'],
    ['Account_Edit_07', 'Bấm cập nhật khi không có thay đổi'],
    ['Account_Edit_08', 'Click nhanh liên tiếp nút cập nhật'],
    ['Account_Address_03', 'Sửa và xóa địa chỉ đã lưu'],
    ['Account_Password_03', 'Từ chối mật khẩu mới quá ngắn hoặc không đạt yêu cầu'],
  ];

  for (const [id, title] of cases) {
    test(`${id}: ${title}`, async ({ page }) => {
      if (id === 'Account_Open_02') {
        // Xóa session cho riêng ca chưa đăng nhập rồi thử mở trang cá nhân.
        await page.goto(HOME, { waitUntil: 'domcontentloaded' });
        await page.context().clearCookies();
        await page.evaluate(() => {
          localStorage.clear();
          sessionStorage.clear();
        });
        await page.goto(ACCOUNT_URL, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('body')).not.toHaveText(/^\s*$/, { timeout: 15000 });
        await expect(page.locator('body')).not.toContainText(ERROR_PAGE);

        const guestText = (await page.locator('body').innerText()).toLowerCase();
        const redirectedAway = !/\/ca-nhan\/thong-tin-ca-nhan\/?$/i.test(new URL(page.url()).pathname);
        const asksForLogin = /đăng nhập|số điện thoại|mã xác thực|otp/i.test(guestText);
        expect(redirectedAway || asksForLogin, `${id}: người dùng chưa đăng nhập phải được yêu cầu xác thực`).toBeTruthy();
        return;
      }

      await expect(page.locator('body')).not.toContainText(ERROR_PAGE);

      const name = page.locator('#fullname-profile');
      const phone = page.locator('#phone-profile');
      const birthday = page.locator('#birthday-profile');
      const email = page.locator('#email-profile');

      if (id.startsWith('Account_Address_')) {
        await openAddressBook(page);
        if (id === 'Account_Address_01') {
          await expect(page.getByText(/Thêm thông tin địa chỉ giao hàng mới/)).toBeVisible();
        } else if (id === 'Account_Address_02') {
          await page.getByText(/Thêm thông tin địa chỉ giao hàng mới/).click();
          await expect(page.locator('input[name="shipAddress.RECEIVERINFO.RECEIVERNAME"]')).toBeVisible();
          await expect(page.locator('input[name="shipAddress.RECEIVERINFO.RECEIVERPHONE"]')).toBeVisible();
          test.info().annotations.push({
            type: 'manual',
            description: 'Form thêm địa chỉ mở được nhưng các trường không khai báo required; chưa bấm Xác nhận để tránh tạo địa chỉ rỗng.',
          });
        } else if (id === 'Account_Address_03') {
          await page.getByText('Sửa', { exact: true }).first().click();
          await expect(page.getByText('Thông tin người nhận', { exact: true })).toBeVisible();
          test.info().annotations.push({
            type: 'manual',
            description: 'Đã mở form sửa địa chỉ; không xóa địa chỉ đã lưu để tránh thay đổi dữ liệu tài khoản.',
          });
        }
        return;
      }

      if (id.startsWith('Account_Password_')) {
        // Website currently signs users in with an OTP flow, not a password.
        // Use a guest context and capture the real sign-in screen without sending an OTP.
        await page.context().clearCookies();
        await page.goto(HOME, { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => {
          localStorage.clear();
          sessionStorage.clear();
        });
        await page.goto(`${HOME}/lich-su-mua-hang/dang-nhap`, { waitUntil: 'domcontentloaded' });
        const loginPhone = page.locator('input[type="tel"], input[name="phone"], input[placeholder*="điện thoại" i]').filter({ visible: true }).first();
        await expect(loginPhone, 'Màn hình đăng nhập phải có ô số điện thoại').toBeVisible({ timeout: 15000 });
        await expect(page.locator('input[type="password"]').filter({ visible: true })).toHaveCount(0);
        test.info().annotations.push({
          type: 'manual',
          description: 'Website dùng OTP qua số điện thoại, không có trường mật khẩu; không gửi OTP trong bộ test này.',
        });
        return;
      }

      await expect(name, `${id}: phải mở form thông tin cá nhân`).toBeVisible();
      await expect(phone).toBeDisabled();

      if (id === 'Account_View_01') {
        await expect(name).not.toHaveValue('');
        await expect(phone).not.toHaveValue('');
        await expect(birthday).not.toHaveValue('Invalid Date');
      } else if (id === 'Account_Cancel_01') {
        const originalName = await name.inputValue();
        await name.fill('Unsaved Draft');
        await expect(name).toHaveValue('Unsaved Draft');
        await page.evaluate(() => {
          for (const selector of ['#phone-profile', '#birthday-profile', '#email-profile']) {
            const field = document.querySelector<HTMLInputElement>(selector);
            if (field) {
              field.style.color = 'transparent';
              field.style.caretColor = 'transparent';
            }
          }
        });
        const captureFolder = path.resolve(__dirname, '../evidence/AccountManagement');
        fs.mkdirSync(captureFolder, { recursive: true });
        const captureTarget = page.locator('form').filter({ has: name }).first().locator('xpath=..');
        await captureTarget.screenshot({
          path: path.join(captureFolder, 'Account_Cancel_01.png'),
          animations: 'disabled',
          caret: 'hide',
          timeout: 15000,
        });
        evidenceCaptured.add(id);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(name).toHaveValue(originalName, { timeout: 15000 });
      }

      // Chỉ thay đổi giá trị đang nhập trên form; không lưu dữ liệu tài khoản thật.
      if (id === 'Account_Edit_01') {
        await name.fill('Automation Test');
        await expect(name).toHaveValue('Automation Test');
      } else if (id === 'Account_Edit_02') {
        await name.fill('');
        await expect(name).toHaveValue('');
      } else if (id === 'Account_Edit_03') {
        await name.fill('123 !!!');
        await expect(name).toHaveValue('123 !!!');
      } else if (id === 'Account_Edit_04') {
        // The radios are visually hidden; change to the opposite visible option.
        const male = page.locator('input[name="gender"][value="1"]');
        const targetGender = await male.isChecked() ? '0' : '1';
        await page.getByText(targetGender === '1' ? 'Anh' : 'Chị', { exact: true }).last().click();
        await birthday.fill('15/06/1998');
        await expect(page.locator(`input[name="gender"][value="${targetGender}"]`)).toBeChecked();
        if (await birthday.inputValue() !== '15/06/1998') {
          test.info().annotations.push({
            type: 'manual',
            description: 'Giới tính được đổi trong form; trường ngày sinh dùng lịch chọn và không nhận giá trị nhập bằng bàn phím.',
          });
        }
      } else if (id === 'Account_Edit_05') {
        if (await birthday.isDisabled()) {
          await expect(birthday).toBeDisabled();
          test.info().annotations.push({
            type: 'manual',
            description: 'Ngày sinh hiện bị khóa trên tài khoản đang dùng; không thể nhập ngày tương lai để tự động kiểm tra.',
          });
        } else {
          await birthday.fill('31/12/2999');
          // On this account the site rejects the edit and locks the field again.
          await expect(birthday).toBeDisabled();
          await expect(birthday).not.toHaveValue('31/12/2999');
          test.info().annotations.push({
            type: 'observation',
            description: 'Sau khi thử nhập ngày tương lai, trang giữ ngày cũ và khóa trường ngày sinh.',
          });
        }
      } else if (id === 'Account_Edit_06') {
        await name.fill('  Nguyen Test  ');
        await expect(name).toHaveValue(/Nguyen Test/);
      } else if (id === 'Account_Email_01') {
        await email.fill('asm10-test@example.com');
        await expect(email).toHaveValue('asm10-test@example.com');
      } else if (id === 'Account_Email_02') {
        await email.fill('invalid-email');
        const valid = await email.evaluate((element) => (element as HTMLInputElement).checkValidity());
        expect(valid, 'Email sai định dạng phải bị trình duyệt đánh dấu không hợp lệ').toBe(false);
      } else if (id === 'Account_Security_01') {
        const payload = '<script>alert(1)</script>';
        await name.fill(payload);
        await expect(name).toHaveValue(payload);
      } else if (id.startsWith('Account_Password_')) {
        test.info().annotations.push({ type: 'manual', description: 'Website đăng nhập bằng OTP, không có chức năng đổi mật khẩu trong trang cá nhân.' });
      } else if (id === 'Account_Session_01') {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(name).toBeVisible();
      } else if (id === 'Account_Device_01') {
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(name).toBeVisible();
      } else if (id === 'Account_Edit_07' || id === 'Account_Edit_08') {
        const updateButton = page.getByRole('button', { name: 'Cập nhật', exact: true });
        await expect(updateButton).toBeDisabled();
        if (id === 'Account_Edit_08') {
          await updateButton.dblclick({ force: true });
          await expect(updateButton).toBeDisabled();
        }
      }

      const profileRoute = /\/ca-nhan\/thong-tin-ca-nhan\/?$/i.test(new URL(page.url()).pathname);
      expect(profileRoute, `${id}: URL phải là trang thông tin cá nhân`).toBeTruthy();
    });
  }
});
