package com.pbl6.reading.config;

import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Tạo (hoặc cập nhật) tài khoản quản trị trong Supabase khi khởi động, nếu có đặt
 * {@code ADMIN_BOOTSTRAP_EMAIL} và {@code ADMIN_BOOTSTRAP_PASSWORD}.
 * <ul>
 *   <li>Chưa có user: thêm {@code auth.users} (mật khẩu bcrypt bằng pgcrypto, email đã xác minh) và
 *       {@code auth.identities} (provider email) để đăng nhập được bằng email/mật khẩu của Supabase Auth;
 *       trigger {@code on_auth_user_created} tự tạo dòng {@code profiles}.</li>
 *   <li>Đã có user: đặt lại mật khẩu, đánh dấu email đã xác minh.</li>
 *   <li>Cả hai trường hợp: {@code profiles.role = 'admin'}, {@code status = 'active'}.</li>
 * </ul>
 * Thiếu biến thì không làm gì; dữ liệu sai hoặc lỗi database chỉ ghi cảnh báo, không chặn backend khởi động.
 * Không bao giờ ghi mật khẩu ra log. Nên xoá hai biến sau khi tài khoản đã được tạo.
 */
@Component
@Profile("connected")
public class AdminAccountBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminAccountBootstrap.class);
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    static final int MIN_PASSWORD_LENGTH = 8;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final String email;
    private final String password;

    public AdminAccountBootstrap(
            JdbcTemplate jdbc,
            TransactionTemplate tx,
            @Value("${ADMIN_BOOTSTRAP_EMAIL:}") String email,
            @Value("${ADMIN_BOOTSTRAP_PASSWORD:}") String password) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.email = email == null ? "" : email.trim().toLowerCase();
        this.password = password == null ? "" : password;
    }

    /** Lý do không hợp lệ, hoặc {@code null} nếu email/mật khẩu dùng được. */
    static String validate(String email, String password) {
        if (email == null || !EMAIL.matcher(email.trim()).matches()) {
            return "ADMIN_BOOTSTRAP_EMAIL không phải email hợp lệ";
        }
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            return "ADMIN_BOOTSTRAP_PASSWORD phải có ít nhất " + MIN_PASSWORD_LENGTH + " ký tự";
        }
        return null;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (email.isEmpty() && password.isEmpty()) {
            return;
        }
        String problem = validate(email, password);
        if (problem != null) {
            log.warn("Bỏ qua tạo tài khoản quản trị: {}", problem);
            return;
        }
        try {
            boolean created = Boolean.TRUE.equals(tx.execute(status -> upsertAdmin()));
            log.info("{} tài khoản quản trị {}", created ? "Đã tạo" : "Đã cập nhật mật khẩu và quyền cho", email);
        } catch (RuntimeException e) {
            log.warn("Không tạo được tài khoản quản trị {}: {}", email, e.getMessage());
        }
    }

    /** Trả {@code true} nếu tạo user mới, {@code false} nếu cập nhật user có sẵn. */
    private boolean upsertAdmin() {
        List<UUID> existing = jdbc.queryForList(
                "select id from auth.users where lower(email) = ? limit 1", UUID.class, email);
        boolean created = existing.isEmpty();
        UUID id;
        if (created) {
            id = UUID.randomUUID();
            jdbc.update("""
                    insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
                    values ('00000000-0000-0000-0000-000000000000', ?, 'authenticated', 'authenticated', ?,
                        extensions.crypt(?, extensions.gen_salt('bf')), now(),
                        '{"provider":"email","providers":["email"]}'::jsonb,
                        jsonb_build_object('full_name', 'Quản trị viên'), now(), now(), '', '', '', '')
                    """, id, email, password);
            jdbc.update("""
                    insert into auth.identities (id, user_id, provider_id, provider, identity_data,
                        last_sign_in_at, created_at, updated_at)
                    values (gen_random_uuid(), ?, ?, 'email',
                        jsonb_build_object('sub', ?::text, 'email', ?::text, 'email_verified', true),
                        now(), now(), now())
                    """, id, id.toString(), id.toString(), email);
        } else {
            id = existing.get(0);
            jdbc.update("""
                    update auth.users
                       set encrypted_password = extensions.crypt(?, extensions.gen_salt('bf')),
                           email_confirmed_at = coalesce(email_confirmed_at, now()),
                           updated_at = now()
                     where id = ?
                    """, password, id);
        }
        // Trigger on_auth_user_created đã tạo profiles; insert phòng khi trigger không có.
        jdbc.update("""
                insert into public.profiles (id, email, full_name, role, status)
                values (?, ?, 'Quản trị viên', 'admin', 'active')
                on conflict (id) do update set role = 'admin', status = 'active'
                """, id, email);
        return created;
    }
}
