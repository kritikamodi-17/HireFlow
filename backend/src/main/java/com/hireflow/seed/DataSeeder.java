package com.hireflow.seed;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import java.util.concurrent.atomic.AtomicInteger;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.auth.Role;
import com.hireflow.auth.UserAccount;
import com.hireflow.auth.UserAccountRepository;
import com.hireflow.candidate.Candidate;
import com.hireflow.candidate.CandidateRepository;
import com.hireflow.job.Job;
import com.hireflow.job.JobRepository;
import com.hireflow.job.JobStatus;
import com.hireflow.matching.EmbeddingProvider;
import com.hireflow.messaging.MessageChannel;
import com.hireflow.messaging.MessageLog;
import com.hireflow.messaging.MessageLogRepository;
import com.hireflow.pipeline.Application;
import com.hireflow.pipeline.ApplicationRepository;
import com.hireflow.pipeline.ApplicationStage;
import com.hireflow.scheduling.InterviewSlot;
import com.hireflow.scheduling.SchedulingService;
import com.hireflow.screening.ScreeningAnswer;
import com.hireflow.screening.ScreeningAnswerRepository;
import com.hireflow.screening.ScreeningService;
import com.hireflow.screening.ScreeningSession;
import com.hireflow.screening.ScreeningSessionRepository;
import com.hireflow.tenant.Tenant;
import com.hireflow.tenant.TenantRepository;

/**
 * Seeds demo data when the database is empty.
 * <p>
 * Demo logins (password {@code Demo@12345}):
 * <ul>
 *   <li>recruiter@acme.com — RECRUITER, Acme Corp</li>
 *   <li>admin@acme.com — ADMIN, Acme Corp</li>
 *   <li>recruiter@brightlabs.com — RECRUITER, BrightLabs</li>
 * </ul>
 */
@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);
    private static final String DEMO_PASSWORD = "Demo@12345";

    private static final List<String> SKILL_POOL = List.of(
            "Java", "Spring Boot", "Kafka", "Redis", "MySQL", "React", "TypeScript",
            "Python", "AWS", "Docker", "Kubernetes", "SQL", "REST", "Hibernate",
            "Angular", "Go", "Azure", "CI/CD", "GraphQL", "Security");

    private static final String[] FIRST = {
            "Alex", "Jordan", "Sam", "Taylor", "Casey", "Riley", "Morgan", "Avery", "Quinn", "Jamie",
            "Cameron", "Drew", "Blake", "Reese", "Skyler", "Parker", "Hayden", "Rowan", "Sage", "Finley"
    };
    private static final String[] LAST = {
            "Nguyen", "Patel", "Garcia", "Kim", "Smith", "Chen", "Brooks", "Lopez", "Singh", "Miller",
            "Davis", "Wilson", "Martinez", "Anderson", "Thomas", "Jackson", "White", "Harris", "Clark", "Lewis"
    };

    private final boolean enabled;
    private final TenantRepository tenantRepository;
    private final UserAccountRepository userRepository;
    private final JobRepository jobRepository;
    private final CandidateRepository candidateRepository;
    private final ApplicationRepository applicationRepository;
    private final MessageLogRepository messageLogRepository;
    private final ScreeningSessionRepository screeningSessionRepository;
    private final ScreeningAnswerRepository screeningAnswerRepository;
    private final SchedulingService schedulingService;
    private final PasswordEncoder passwordEncoder;
    private final EmbeddingProvider embeddingProvider;

    public DataSeeder(
            @Value("${hireflow.seed.enabled:true}") boolean enabled,
            TenantRepository tenantRepository,
            UserAccountRepository userRepository,
            JobRepository jobRepository,
            CandidateRepository candidateRepository,
            ApplicationRepository applicationRepository,
            MessageLogRepository messageLogRepository,
            ScreeningSessionRepository screeningSessionRepository,
            ScreeningAnswerRepository screeningAnswerRepository,
            SchedulingService schedulingService,
            PasswordEncoder passwordEncoder,
            EmbeddingProvider embeddingProvider) {
        this.enabled = enabled;
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
        this.jobRepository = jobRepository;
        this.candidateRepository = candidateRepository;
        this.applicationRepository = applicationRepository;
        this.messageLogRepository = messageLogRepository;
        this.screeningSessionRepository = screeningSessionRepository;
        this.screeningAnswerRepository = screeningAnswerRepository;
        this.schedulingService = schedulingService;
        this.passwordEncoder = passwordEncoder;
        this.embeddingProvider = embeddingProvider;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!enabled || tenantRepository.count() > 0) {
            return;
        }
        log.info("Seeding HireFlow demo data...");
        Random random = new Random(42);

        Tenant acme = tenant("Acme Corp", "acme");
        Tenant bright = tenant("BrightLabs", "brightlabs");
        Tenant nova = tenant("NovaHire", "novahire");

        String hash = passwordEncoder.encode(DEMO_PASSWORD);
        user(acme, "recruiter@acme.com", "Acme Recruiter", Role.RECRUITER, hash);
        user(acme, "admin@acme.com", "Acme Admin", Role.ADMIN, hash);
        user(bright, "recruiter@brightlabs.com", "Bright Recruiter", Role.RECRUITER, hash);
        user(nova, "recruiter@novahire.com", "Nova Recruiter", Role.RECRUITER, hash);

        List<Job> acmeJobs = seedJobs(acme, 8, random);
        List<Job> brightJobs = seedJobs(bright, 6, random);
        List<Job> novaJobs = seedJobs(nova, 6, random);

        List<Candidate> acmeCandidates = seedCandidates(acme, 200, random);
        List<Candidate> brightCandidates = seedCandidates(bright, 150, random);
        List<Candidate> novaCandidates = seedCandidates(nova, 150, random);

        seedApplications(acme, acmeJobs, acmeCandidates, random);
        seedApplications(bright, brightJobs, brightCandidates, random);
        seedApplications(nova, novaJobs, novaCandidates, random);

        seedMessages(acme, acmeCandidates);
        seedScreeningSample(acme);
        seedSlots(acme, acmeJobs.get(0));

        log.info("Seed complete: tenants={}, jobs={}, candidates={}",
                tenantRepository.count(), jobRepository.count(), candidateRepository.count());
    }

    private Tenant tenant(String name, String slug) {
        Tenant t = new Tenant();
        t.setName(name);
        t.setSlug(slug);
        return tenantRepository.save(t);
    }

    private void user(Tenant tenant, String email, String fullName, Role role, String hash) {
        UserAccount u = new UserAccount();
        u.setTenantId(tenant.getId());
        u.setEmail(email);
        u.setFullName(fullName);
        u.setRole(role);
        u.setPasswordHash(hash);
        userRepository.save(u);
    }

    private List<Job> seedJobs(Tenant tenant, int count, Random random) {
        String[] titles = {
                "Senior Java Engineer", "Frontend Engineer", "Platform SRE", "Data Engineer",
                "Product Designer", "Mobile Engineer", "Security Engineer", "ML Engineer",
                "DevOps Engineer", "Full Stack Engineer"
        };
        List<Job> jobs = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            Job job = new Job();
            job.setTenantId(tenant.getId());
            job.setTitle(titles[i % titles.length] + " (" + tenant.getSlug() + ")");
            job.setSkills(pickSkills(random, 4 + random.nextInt(3)));
            job.setMinExperienceYears(1 + random.nextInt(6));
            job.setLocation(random.nextBoolean() ? "Remote" : "San Francisco, CA");
            job.setDescription("Join " + tenant.getName() + " to build recruiting automation. Skills: "
                    + String.join(", ", job.getSkills()));
            job.setStatus(JobStatus.OPEN);
            job.setEmbedding(embeddingProvider.embed(job.getTitle() + " " + String.join(" ", job.getSkills())));
            jobs.add(jobRepository.save(job));
        }
        return jobs;
    }

    private List<Candidate> seedCandidates(Tenant tenant, int count, Random random) {
        List<Candidate> list = new ArrayList<>(count);
        AtomicInteger seq = new AtomicInteger();
        for (int i = 0; i < count; i++) {
            String first = FIRST[random.nextInt(FIRST.length)];
            String last = LAST[random.nextInt(LAST.length)];
            String email = (first + "." + last + seq.incrementAndGet() + "@" + tenant.getSlug() + ".example.com")
                    .toLowerCase(Locale.ROOT);
            Candidate c = new Candidate();
            c.setTenantId(tenant.getId());
            c.setName(first + " " + last);
            c.setEmail(email);
            c.setPhone("+1555" + String.format("%07d", random.nextInt(10_000_000)));
            c.setSkills(pickSkills(random, 3 + random.nextInt(5)));
            c.setYearsExperience(random.nextInt(12));
            c.setResumeText(c.getName() + " has " + c.getYearsExperience()
                    + " years experience with " + String.join(", ", c.getSkills())
                    + ". Built scalable services and collaborated across teams.");
            c.setEmbedding(embeddingProvider.embed(c.getResumeText()));
            list.add(c);
        }
        return candidateRepository.saveAll(list);
    }

    private void seedApplications(Tenant tenant, List<Job> jobs, List<Candidate> candidates, Random random) {
        ApplicationStage[] stages = ApplicationStage.values();
        int apps = Math.min(40, candidates.size());
        for (int i = 0; i < apps; i++) {
            Job job = jobs.get(i % jobs.size());
            Candidate candidate = candidates.get(i);
            if (applicationRepository.findByJobIdAndCandidateId(job.getId(), candidate.getId()).isPresent()) {
                continue;
            }
            Application app = new Application();
            app.setTenantId(tenant.getId());
            app.setJobId(job.getId());
            app.setCandidateId(candidate.getId());
            ApplicationStage stage = stages[random.nextInt(stages.length)];
            app.setStage(stage);
            app.setSource("SEED");
            if (stage == ApplicationStage.HIRED) {
                app.setHiredAt(Instant.now().minus(7 + random.nextInt(20), ChronoUnit.DAYS));
                app.setCreatedAt(app.getHiredAt().minus(14 + random.nextInt(30), ChronoUnit.DAYS));
            }
            applicationRepository.save(app);
        }
    }

    private void seedMessages(Tenant tenant, List<Candidate> candidates) {
        for (int i = 0; i < 10 && i < candidates.size(); i++) {
            MessageLog out = new MessageLog();
            out.setTenantId(tenant.getId());
            out.setCandidateId(candidates.get(i).getId());
            out.setChannel(i % 2 == 0 ? MessageChannel.EMAIL : MessageChannel.SMS);
            out.setDirection("OUTBOUND");
            out.setSubject("Opportunity at " + tenant.getName());
            out.setBody("Hi " + candidates.get(i).getName() + ", interested in chatting about an open role?");
            messageLogRepository.save(out);
            if (i % 3 == 0) {
                MessageLog inbound = new MessageLog();
                inbound.setTenantId(tenant.getId());
                inbound.setCandidateId(candidates.get(i).getId());
                inbound.setChannel(out.getChannel());
                inbound.setDirection("INBOUND");
                inbound.setSubject("Re: Opportunity");
                inbound.setBody("Thanks, I'm interested!");
                messageLogRepository.save(inbound);
            }
        }
    }

    private void seedScreeningSample(Tenant tenant) {
        applicationRepository.findByTenantId(tenant.getId()).stream().findFirst().ifPresent(app -> {
            ScreeningSession session = new ScreeningSession();
            session.setTenantId(tenant.getId());
            session.setApplicationId(app.getId());
            session.setCurrentIndex(2);
            session.setCompleted(false);
            session = screeningSessionRepository.save(session);
            ScreeningAnswer a1 = new ScreeningAnswer();
            a1.setSessionId(session.getId());
            a1.setQuestion(ScreeningService.QUESTIONS.get(0));
            a1.setAnswer("I am excited about recruiting automation and platform engineering.");
            a1.setScore(0.75);
            screeningAnswerRepository.save(a1);
            ScreeningAnswer a2 = new ScreeningAnswer();
            a2.setSessionId(session.getId());
            a2.setQuestion(ScreeningService.QUESTIONS.get(1));
            a2.setAnswer("Led a multi-team project delivering a messaging pipeline with Kafka.");
            a2.setScore(0.85);
            screeningAnswerRepository.save(a2);
        });
    }

    private void seedSlots(Tenant tenant, Job job) {
        Instant base = Instant.now().plus(2, ChronoUnit.DAYS).truncatedTo(ChronoUnit.HOURS);
        for (int i = 0; i < 5; i++) {
            Instant start = base.plus(i * 2L, ChronoUnit.HOURS);
            schedulingService.createSlot(tenant.getId(), job.getId(), start, start.plus(1, ChronoUnit.HOURS));
        }
    }

    private List<String> pickSkills(Random random, int n) {
        List<String> copy = new ArrayList<>(SKILL_POOL);
        List<String> picked = new ArrayList<>();
        for (int i = 0; i < n && !copy.isEmpty(); i++) {
            picked.add(copy.remove(random.nextInt(copy.size())));
        }
        return picked;
    }
}
