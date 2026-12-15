package com.hireflow.rediscovery;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.hireflow.candidate.Candidate;
import com.hireflow.candidate.CandidateRepository;
import com.hireflow.job.Job;
import com.hireflow.matching.MatchResult;
import com.hireflow.matching.MatchingService;
import com.hireflow.pipeline.Application;
import com.hireflow.pipeline.ApplicationRepository;

@Service
public class RediscoveryService {

    private final CandidateRepository candidateRepository;
    private final ApplicationRepository applicationRepository;
    private final MatchingService matchingService;

    public RediscoveryService(
            CandidateRepository candidateRepository,
            ApplicationRepository applicationRepository,
            MatchingService matchingService) {
        this.candidateRepository = candidateRepository;
        this.applicationRepository = applicationRepository;
        this.matchingService = matchingService;
    }

    @Transactional(readOnly = true)
    public List<MatchResult> findPastMatches(Long tenantId, Job job, int limit) {
        Set<Long> alreadyApplied = applicationRepository.findByTenantIdAndJobIdOrderByUpdatedAtDesc(tenantId, job.getId())
                .stream()
                .map(Application::getCandidateId)
                .collect(Collectors.toCollection(HashSet::new));

        List<Candidate> candidates = candidateRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
        return candidates.stream()
                .filter(c -> !alreadyApplied.contains(c.getId()))
                .map(c -> matchingService.score(job, c))
                .sorted((a, b) -> Integer.compare(b.score(), a.score()))
                .limit(Math.max(1, limit))
                .toList();
    }
}
