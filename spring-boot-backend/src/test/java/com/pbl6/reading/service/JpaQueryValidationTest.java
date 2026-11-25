package com.pbl6.reading.service;

import static org.junit.jupiter.api.Assertions.assertFalse;

import com.pbl6.reading.entity.Document;
import com.pbl6.reading.entity.ProcessingJob;
import com.pbl6.reading.entity.Profile;
import com.pbl6.reading.entity.SystemLog;
import com.pbl6.reading.entity.enums.AccountStatus;
import com.pbl6.reading.entity.enums.AppRole;
import com.pbl6.reading.entity.enums.DocumentStatus;
import com.pbl6.reading.entity.enums.JobStatus;
import com.pbl6.reading.repository.ProfileRepository;
import com.pbl6.reading.repository.DocumentRepository;
import com.pbl6.reading.repository.DocumentPageRepository;
import com.pbl6.reading.repository.DocumentElementRepository;
import com.pbl6.reading.repository.ProcessingJobRepository;
import com.pbl6.reading.repository.ReadingSessionRepository;
import com.pbl6.reading.repository.ReadingPositionRepository;
import com.pbl6.reading.repository.VoiceCommandLogRepository;
import com.pbl6.reading.repository.SystemLogRepository;
import com.pbl6.reading.repository.FormulaRepository;
import com.pbl6.reading.repository.FigureRepository;
import com.pbl6.reading.repository.DocumentTableRepository;
import jakarta.persistence.Entity;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Root;
import java.lang.reflect.Method;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.Session;
import org.hibernate.SessionFactory;
import org.hibernate.boot.MetadataSources;
import org.hibernate.boot.registry.StandardServiceRegistry;
import org.hibernate.boot.registry.StandardServiceRegistryBuilder;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.parser.PartTree;

/**
 * Kiểm tra truy vấn mà không cần database: dựng Hibernate SessionFactory (dialect PostgreSQL, không kết nối),
 * biên dịch mọi @Query/Specification và phân tích tên phương thức truy vấn theo thuộc tính của entity.
 * Bắt lỗi chính tả thuộc tính/JPQL sớm, thay vì để backend không khởi động được ở profile connected.
 */
class JpaQueryValidationTest {
    private static StandardServiceRegistry registry;
    private static SessionFactory sessionFactory;

    private static final List<Class<?>> REPOSITORIES = List.of(ProfileRepository.class, DocumentRepository.class,
        DocumentPageRepository.class, DocumentElementRepository.class, ProcessingJobRepository.class,
        ReadingSessionRepository.class, ReadingPositionRepository.class, VoiceCommandLogRepository.class,
        SystemLogRepository.class, FormulaRepository.class, FigureRepository.class, DocumentTableRepository.class);

    @BeforeAll
    static void buildSessionFactory() throws Exception {
        registry = new StandardServiceRegistryBuilder()
            .applySetting("hibernate.dialect", "org.hibernate.dialect.PostgreSQLDialect")
            .applySetting("hibernate.boot.allow_jdbc_metadata_access", "false")
            .applySetting("hibernate.temp.use_jdbc_metadata_defaults", "false")
            .build();
        MetadataSources sources = new MetadataSources(registry);
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Entity.class));
        for (BeanDefinition definition : scanner.findCandidateComponents("com.pbl6.reading.entity")) {
            sources.addAnnotatedClass(Class.forName(definition.getBeanClassName()));
        }
        sessionFactory = sources.buildMetadata().buildSessionFactory();
    }

    @AfterAll
    static void close() {
        if (sessionFactory != null) {
            sessionFactory.close();
        }
        if (registry != null) {
            StandardServiceRegistryBuilder.destroy(registry);
        }
    }

    @Test
    void everyQueryAnnotationCompiles() {
        List<String> checked = new ArrayList<>();
        try (Session session = sessionFactory.openSession()) {
            for (Class<?> repository : REPOSITORIES) {
                for (Method method : repository.getDeclaredMethods()) {
                    Query query = method.getAnnotation(Query.class);
                    if (query != null) {
                        session.createQuery(query.value()); // ném lỗi nếu JPQL sai
                        checked.add(repository.getSimpleName() + "." + method.getName());
                    }
                }
            }
        }
        assertFalse(checked.isEmpty());
    }

    @Test
    void derivedQueryNamesResolveAgainstEntities() {
        Class<?>[] entityOf = {Profile.class};
        List<String> checked = new ArrayList<>();
        for (Class<?> repository : REPOSITORIES) {
            Class<?> entity = entityType(repository);
            for (Method method : repository.getDeclaredMethods()) {
                boolean derived = method.getAnnotation(Query.class) == null && !method.isAnnotationPresent(Override.class)
                    && method.getName().matches("(find|count|exists|delete).*By.*");
                if (derived) {
                    new PartTree(method.getName(), entity); // ném PropertyReferenceException nếu thuộc tính sai
                    checked.add(repository.getSimpleName() + "." + method.getName());
                }
            }
        }
        assertFalse(checked.isEmpty());
        assertFalse(entityOf.length == 0);
    }

    @Test
    void adminSpecificationsCompileForAllFilterCombinations() {
        try (Session session = sessionFactory.openSession()) {
            compile(session, Profile.class, AdminSpecs.profiles(null, null, null));
            compile(session, Profile.class, AdminSpecs.profiles(AccountStatus.locked, AppRole.admin, "nguyen_%"));
            compile(session, Document.class, AdminSpecs.documents(null, null, null));
            compile(session, Document.class, AdminSpecs.documents(DocumentStatus.failed, UUID.randomUUID(), "bài"));
            compile(session, ProcessingJob.class, AdminSpecs.jobs(null, null));
            compile(session, ProcessingJob.class, AdminSpecs.jobs(JobStatus.failed, UUID.randomUUID()));
            compile(session, SystemLog.class, AdminSpecs.logs(null, null, null, null));
            compile(session, SystemLog.class, AdminSpecs.logs("error", "document_processing", Instant.now(), "lỗi"));
        }
    }

    private static <T> void compile(Session session, Class<T> type, Specification<T> spec) {
        CriteriaBuilder cb = session.getCriteriaBuilder();
        CriteriaQuery<T> query = cb.createQuery(type);
        Root<T> root = query.from(type);
        query.select(root).where(spec.toPredicate(root, query, cb));
        session.createQuery(query); // biên dịch sang HQL, không cần chạy
    }

    /** Lấy kiểu entity từ tham số generic đầu tiên của JpaRepository. */
    private static Class<?> entityType(Class<?> repository) {
        for (java.lang.reflect.Type type : repository.getGenericInterfaces()) {
            if (type instanceof java.lang.reflect.ParameterizedType parameterized
                    && parameterized.getActualTypeArguments().length > 0
                    && parameterized.getActualTypeArguments()[0] instanceof Class<?> entity
                    && entity.isAnnotationPresent(Entity.class)) {
                return entity;
            }
        }
        throw new IllegalStateException("Không xác định được entity của " + repository);
    }
}
